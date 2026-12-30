import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { extract } from "tar";
import type { ReadEntry } from "tar";
import { githubHeaders } from "./repoApi.js";
import type { GithubRepoRef } from "../../utils/githubRepo.js";

/** Limits for one download. Exported so the tests can use smaller ones. */
export type DownloadLimits = {
  /** Most bytes of the .tar.gz itself (what crosses the network). */
  readonly maxCompressedBytes: number;
  /** Most bytes of all extracted files together (zip-bomb guard). */
  readonly maxExtractedBytes: number;
  /** Most files and folders in the archive. */
  readonly maxEntries: number;
  /** The whole download + extract gives up after this. */
  readonly timeoutMs: number;
};

/** Defaults: a bit above MAX_REPO_SIZE_KB, because the API's size is only an estimate. */
export const DEFAULT_LIMITS: DownloadLimits = {
  maxCompressedBytes: 80 * 1024 * 1024,
  maxExtractedBytes: 400 * 1024 * 1024,
  maxEntries: 50_000,
  timeoutMs: 120_000,
};

/** What to download: one commit of one repo. */
export type DownloadRequest = GithubRepoRef & {
  /** The commit to download (from getCommitSha), so links stay exact. */
  readonly sha: string;
  /** Optional token. Public repos: none. Private repos: a 1-hour installation token, never stored. */
  readonly token?: string;
  /** Defaults to {@link DEFAULT_LIMITS}. */
  readonly limits?: DownloadLimits;
};

/** Only these entry types are written to disk. No links, devices or FIFOs. */
const ALLOWED_TYPES: ReadonlySet<string> = new Set(["File", "OldFile", "ContiguousFile", "Directory"]);

/**
 * Wraps a byte stream and errors it once more than `max` bytes passed.
 * Counting here, not trusting Content-Length, also stops a server that lies.
 *
 * @param max - The most bytes allowed through.
 * @returns A TransformStream that counts bytes.
 * @example
 * const limited = res.body.pipeThrough(byteLimit(1024));
 */
export function byteLimit(max: number): TransformStream<Uint8Array, Uint8Array> {
  let seen = 0;
  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk: Uint8Array, controller: TransformStreamDefaultController<Uint8Array>): void {
      seen += chunk.byteLength;
      if (seen > max) {
        controller.error(new Error(`Download is larger than ${max} bytes`));
        return;
      }
      controller.enqueue(chunk);
    },
  });
}

/**
 * Extracts a GitHub .tar.gz stream into `dir`, safely.
 * - strip: 1 removes GitHub's top folder ("OWASP-NodeGoat-e0f6c4c/").
 * - Only files and folders: a symlink in the repo could point at /etc/passwd
 *   or ~/.ssh, and a later read would follow it out of `dir`.
 * - The tar library already refuses absolute paths and "..", and it does not
 *   set the archive's owner or setuid bits (we run as the "node" user).
 * - Stops with an error past `maxEntries` or `maxExtractedBytes`.
 *
 * @param input - The gzipped tar bytes.
 * @param dir - An empty folder to extract into.
 * @param limits - Size and count limits.
 * @returns Resolves once every file is written.
 * @throws {Error} On a broken archive or when a limit is hit.
 * @example
 * await extractRepoTarball(res.body, "/tmp/crimsonscan-repo-abc", DEFAULT_LIMITS);
 */
export async function extractRepoTarball(
  input: ReadableStream<Uint8Array>,
  dir: string,
  limits: DownloadLimits,
): Promise<void> {
  let entries = 0;
  let bytes = 0;
  let limitError: Error | null = null;

  await extract({
    input,
    cwd: dir,
    strip: 1,
    preservePaths: false, // the default, written out: never allow "/" or ".." paths
    filter: (_entryPath: string, entry: ReadEntry): boolean => {
      entries += 1;
      bytes += entry.size;
      if (entries > limits.maxEntries) {
        limitError ??= new Error(`Repository has more than ${limits.maxEntries} files`);
      } else if (bytes > limits.maxExtractedBytes) {
        limitError ??= new Error(`Repository is larger than ${limits.maxExtractedBytes} bytes unpacked`);
      }
      return limitError === null && ALLOWED_TYPES.has(entry.type);
    },
  });

  if (limitError !== null) throw limitError;
}

/** The only host a tarball may come from. */
const CODELOAD_HOST = "codeload.github.com";

/**
 * Where to download one commit's .tar.gz from.
 * - Public repo (no token): codeload directly, the host the /tarball/ API redirects to anyway.
 * - Private repo (installation token): ask api.github.com, which answers 302 with a
 *   signed codeload URL valid for a few minutes. We read that Location ourselves instead of
 *   following it, so the token is never sent to another host and the host is checked.
 *
 * @param request - Owner, repo, SHA and the optional token.
 * @returns An https://codeload.github.com/... URL.
 * @throws {Error} If GitHub does not answer with a codeload redirect.
 * @example
 * await tarballUrl({ owner: "OWASP", repo: "NodeGoat", sha }); // "https://codeload.github.com/OWASP/NodeGoat/tar.gz/<sha>"
 */
export async function tarballUrl(request: Pick<DownloadRequest, "owner" | "repo" | "sha" | "token">): Promise<string> {
  const { owner, repo, sha, token } = request;
  if (token === undefined) return `https://${CODELOAD_HOST}/${owner}/${repo}/tar.gz/${sha}`;

  const res: Response = await fetch(`https://api.github.com/repos/${owner}/${repo}/tarball/${sha}`, {
    headers: githubHeaders("application/vnd.github+json", token),
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
  });
  const location: string | null = res.headers.get("location");
  if (res.status !== 302 || location === null) {
    throw new Error(`Private repository download failed with HTTP ${res.status}`);
  }
  const url = new URL(location);
  if (url.protocol !== "https:" || url.hostname !== CODELOAD_HOST) {
    throw new Error("Private repository download redirected to an unexpected host");
  }
  return url.toString();
}

/**
 * Downloads ONE commit of a repo (public, or private with a token) into a new temp folder.
 * The download step is kept apart from the Semgrep step on purpose: the
 * private-repos PR only swaps the token here, and Semgrep never changes.
 *
 * The caller owns the folder and MUST delete it (see {@link removeRepoDir}),
 * best in a `finally`. On any error here the folder is already deleted.
 *
 * @param request - Owner, repo, commit SHA, optional token and limits.
 * @returns The absolute path of the folder with the repo's files.
 * @throws {Error} On HTTP errors, timeouts or when a limit is hit.
 * @example
 * const dir = await downloadRepo({ owner: "OWASP", repo: "NodeGoat", sha });
 * try { ... } finally { await removeRepoDir(dir); }
 */
export async function downloadRepo(request: DownloadRequest): Promise<string> {
  const { owner, repo, sha, token } = request;
  const limits: DownloadLimits = request.limits ?? DEFAULT_LIMITS;
  const dir: string = await mkdtemp(path.join(tmpdir(), "crimsonscan-repo-"));

  try {
    const res: Response = await fetch(await tarballUrl({ owner, repo, sha, ...(token !== undefined && { token }) }), {
      // Public: no auth. Private: the signed codeload URL already carries its own short token.
      // (Not githubHeaders(): its default token must not reach codeload.)
      headers: { Accept: "application/octet-stream", "User-Agent": "CrimsonScan" },
      redirect: "error",
      signal: AbortSignal.timeout(limits.timeoutMs), // covers the body too, not only the headers
    });
    if (!res.ok || res.body === null) {
      throw new Error(`Repository download failed with HTTP ${res.status}`);
    }

    const declared = Number(res.headers.get("content-length") ?? "0");
    if (declared > limits.maxCompressedBytes) {
      throw new Error(`Repository download is larger than ${limits.maxCompressedBytes} bytes`);
    }

    await extractRepoTarball(res.body.pipeThrough(byteLimit(limits.maxCompressedBytes)), dir, limits);
    return dir;
  } catch (err: unknown) {
    await removeRepoDir(dir);
    throw err;
  }
}

/**
 * Deletes a folder from {@link downloadRepo}. Never throws: a failed cleanup
 * is logged, it must not turn a good scan into a failed one.
 *
 * @param dir - The folder to delete.
 * @returns Resolves when it is gone (or the delete failed and was logged).
 * @example
 * await removeRepoDir(dir);
 */
export async function removeRepoDir(dir: string): Promise<void> {
  try {
    await rm(dir, { recursive: true, force: true });
  } catch (err: unknown) {
    console.error("[code-scan] could not delete temp repo folder:", err);
  }
}
