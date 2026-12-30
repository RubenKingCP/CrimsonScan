import * as z from "zod";
import { env } from "../../config/env.js";
import type { GithubRepoRef } from "../../utils/githubRepo.js";

/** Largest repo we download, in KB, as GitHub's API reports it (`size`). ~50 MB. */
export const MAX_REPO_SIZE_KB = 50_000;

/** Every GitHub API call gives up after this. */
const API_TIMEOUT_MS = 15_000;

/**
 * A problem the user can fix (private repo, typo, too big).
 * Its message is safe to show in the UI; anything else stays in the logs.
 */
export class RepoError extends Error {
  override readonly name = "RepoError";
}

/** The repo facts a code scan needs. */
export type RepoInfo = {
  readonly defaultBranch: string;
  readonly sizeKb: number;
};

/** Only the fields we read from GET /repos/{owner}/{repo}. Zod drops the rest. */
const repoResponseSchema = z.object({
  private: z.boolean(),
  default_branch: z.string().min(1),
  size: z.number().int().nonnegative(),
});

/** A full commit SHA: 40 lowercase hex characters. */
const SHA_RE = /^[0-9a-f]{40}$/;

/**
 * Headers for api.github.com. A token is optional: without one GitHub allows
 * 60 requests/hour per IP, with a no-permission fine-grained token 5000.
 * The private-repos PR passes an installation token here instead.
 *
 * @param accept - The media type to ask for.
 * @param token - Optional bearer token.
 * @returns The request headers.
 * @example
 * githubHeaders("application/vnd.github+json"); // { Accept: ..., "User-Agent": "CrimsonScan", ... }
 */
export function githubHeaders(accept: string, token: string | undefined = env.GITHUB_API_TOKEN): Record<string, string> {
  return {
    Accept: accept,
    "User-Agent": "CrimsonScan", // GitHub rejects API calls without one
    "X-GitHub-Api-Version": "2022-11-28",
    ...(token !== undefined && { Authorization: `Bearer ${token}` }),
  };
}

/** GET /repos/{owner}/{repo}, parsed. 404 (missing, or private without a token) -> RepoError. */
async function lookupRepo(
  ref: GithubRepoRef,
  token: string | undefined,
  notFoundMessage: string,
): Promise<z.infer<typeof repoResponseSchema>> {
  // owner/repo passed the strict regexes in parseGithubRepo, so they are safe in a path.
  const res: Response = await fetch(`https://api.github.com/repos/${ref.owner}/${ref.repo}`, {
    headers: githubHeaders("application/vnd.github+json", token),
    redirect: "error", // a renamed repo answers 301: ask the user for the new URL instead
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
  });

  if (res.status === 404) {
    throw new RepoError(notFoundMessage);
  }
  if (!res.ok) {
    throw new Error(`GitHub API answered ${res.status} for the repo lookup`);
  }

  const parsed = repoResponseSchema.safeParse(await res.json());
  if (!parsed.success) {
    throw new Error("GitHub API returned an unexpected repo shape");
  }
  const repo = parsed.data;
  if (repo.size > MAX_REPO_SIZE_KB) {
    throw new RepoError(`This repository is too big to scan (over ${MAX_REPO_SIZE_KB / 1000} MB).`);
  }
  return repo;
}

/**
 * Looks a repo up on the GitHub API and checks that we may scan it:
 * it must exist, be PUBLIC and be at most {@link MAX_REPO_SIZE_KB}.
 * Without a token GitHub answers 404 for a private repo, the same as for
 * a missing one, so both get the same message.
 *
 * @param ref - Owner + repo, already validated by parseGithubRepo.
 * @returns The default branch and size.
 * @throws {RepoError} If the repo is missing, private or too big (message is UI-safe).
 * @throws {Error} If GitHub is down or rate-limits us.
 * @example
 * const info = await getPublicRepoInfo({ owner: "OWASP", repo: "NodeGoat" });
 * info.defaultBranch; // "master"
 */
export async function getPublicRepoInfo(ref: GithubRepoRef): Promise<RepoInfo> {
  const repo = await lookupRepo(
    ref,
    env.GITHUB_API_TOKEN,
    "Repository not found. For a private repository, connect GitHub on your profile page first.",
  );
  if (repo.private) {
    throw new RepoError("This repository is private. Connect GitHub on your profile page to scan it.");
  }
  return { defaultBranch: repo.default_branch, sizeKb: repo.size };
}

/**
 * Same lookup with a GitHub App installation token, so PRIVATE repos are allowed.
 * The token is limited to this one repo, so it can't read any other.
 *
 * @param ref - Owner + repo, already validated by parseGithubRepo.
 * @param token - Installation token from getRepoToken (1 hour, read-only, not stored).
 * @returns The default branch and size.
 * @throws {RepoError} If the repo is missing or too big (message is UI-safe).
 * @example
 * const info = await getAppRepoInfo({ owner: "me", repo: "private-app" }, token);
 */
export async function getAppRepoInfo(ref: GithubRepoRef, token: string): Promise<RepoInfo> {
  const repo = await lookupRepo(ref, token, "Repository not found in the repositories you shared with CrimsonScan.");
  return { defaultBranch: repo.default_branch, sizeKb: repo.size };
}

/**
 * Resolves a branch to the commit SHA it points at RIGHT NOW.
 * The scan downloads exactly this commit, so every link in the results
 * (`/blob/<sha>/file#L10`) keeps pointing at the code that was scanned,
 * even after new pushes.
 *
 * @param ref - Owner + repo.
 * @param branch - Usually the default branch from {@link getPublicRepoInfo}.
 * @param token - Optional token (private repos later: a short-lived installation token, never stored).
 * @returns The 40-character commit SHA.
 * @throws {Error} If GitHub fails or does not answer with a SHA.
 * @example
 * await getCommitSha({ owner: "OWASP", repo: "NodeGoat" }, "master"); // "e0f6c4c4..."
 */
export async function getCommitSha(
  ref: GithubRepoRef,
  branch: string,
  token: string | undefined = env.GITHUB_API_TOKEN,
): Promise<string> {
  // The branch name comes from GitHub, not the user, but it may contain "/" or "#".
  const res: Response = await fetch(
    `https://api.github.com/repos/${ref.owner}/${ref.repo}/commits/${encodeURIComponent(branch)}`,
    {
      // This media type makes GitHub answer with the bare SHA as text.
      headers: githubHeaders("application/vnd.github.sha", token),
      redirect: "error",
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    },
  );
  if (!res.ok) {
    throw new Error(`GitHub API answered ${res.status} for the commit lookup`);
  }

  const sha: string = (await res.text()).trim();
  if (!SHA_RE.test(sha)) {
    throw new Error("GitHub API did not return a commit SHA");
  }
  return sha;
}
