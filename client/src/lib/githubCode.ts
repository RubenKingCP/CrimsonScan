/** The parts of a GitHub permalink that a code finding stores in `url`. */
export type GithubPermalink = {
  readonly owner: string;
  readonly repo: string;
  readonly sha: string;
  /** Still URL-encoded, exactly as in the link (e.g. "app/a%23b.js"). */
  readonly encodedPath: string;
};

/** `/owner/repo/blob/<40 hex sha>/path...`. Same name rules as the server's parseGithubRepo. */
const PERMALINK_PATH_RE = /^\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})\/blob\/([0-9a-f]{40})\/(.+)$/;

/**
 * Reads a GitHub permalink pinned to a commit. Anything else (another host,
 * a branch name instead of a SHA, a "..") gives null, so the app never fetches
 * a URL it did not expect, even if a stored finding was tampered with.
 *
 * @param url - A finding's `url`.
 * @returns The parts, or null.
 * @example
 * parseGithubPermalink("https://github.com/OWASP/NodeGoat/blob/<sha>/app/x.js#L3");
 * // { owner: "OWASP", repo: "NodeGoat", sha: "<sha>", encodedPath: "app/x.js" }
 */
export function parseGithubPermalink(url: string): GithubPermalink | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== "github.com" || parsed.port !== "") return null;

  const m: RegExpMatchArray | null = parsed.pathname.match(PERMALINK_PATH_RE);
  if (m === null) return null;
  const [, owner, repo, sha, encodedPath] = m;
  if (owner === undefined || repo === undefined || sha === undefined || encodedPath === undefined) return null;
  if (encodedPath.split("/").some((part: string): boolean => part === ".." || part === ".")) return null;

  return { owner, repo, sha, encodedPath };
}

/**
 * The raw file URL for a permalink (plain text, no GitHub page around it).
 *
 * @param link - From {@link parseGithubPermalink}.
 * @returns e.g. "https://raw.githubusercontent.com/OWASP/NodeGoat/<sha>/app/x.js".
 * @example
 * rawFileUrl({ owner: "o", repo: "r", sha: "abc...", encodedPath: "a.js" });
 * // "https://raw.githubusercontent.com/o/r/abc.../a.js"
 */
export function rawFileUrl(link: GithubPermalink): string {
  return `https://raw.githubusercontent.com/${link.owner}/${link.repo}/${link.sha}/${link.encodedPath}`;
}

/** One numbered line of a snippet. */
export type SnippetLine = {
  readonly number: number;
  readonly text: string;
  /** True for the lines the finding points at. */
  readonly hit: boolean;
};

/**
 * Cuts the finding's lines out of a file, with a few lines of context.
 *
 * @param source - The whole file.
 * @param start - First line of the finding (1-based).
 * @param end - Last line of the finding (1-based).
 * @param context - Extra lines above and below.
 * @returns The numbered lines (at most 30 hit lines, so a huge range stays readable).
 * @example
 * sliceLines("a\nb\nc\nd", 2, 2, 1); // lines 1-3, line 2 marked as hit
 */
export function sliceLines(source: string, start: number, end: number, context: number = 2): SnippetLine[] {
  const lines: readonly string[] = source.split(/\r?\n/);
  const last: number = Math.min(end, start + 29);
  const from: number = Math.max(1, start - context);
  const to: number = Math.min(lines.length, last + context);

  const out: SnippetLine[] = [];
  for (let n = from; n <= to; n += 1) {
    out.push({ number: n, text: lines[n - 1] ?? "", hit: n >= start && n <= last });
  }
  return out;
}
