/** A GitHub repository, as owner + name. */
export type GithubRepoRef = {
  readonly owner: string;
  readonly repo: string;
};

/**
 * GitHub's own rules for a user/org name: letters, digits and single hyphens,
 * no hyphen at the start or end, at most 39 characters.
 */
const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

/** Repository names: letters, digits, ".", "_" and "-", at most 100 characters. */
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;

/**
 * Parses a public GitHub repository URL. Only the plain repo page is accepted,
 * so the result can be pasted into API paths without any further escaping.
 *
 * Accepted: `https://github.com/<owner>/<repo>`, optionally ending in `.git` or `/`.
 * Rejected: http://, any other host (also www.github.com), a port, a login
 * (`user:pass@`), a query or hash, extra path parts like `/tree/main`, and the
 * names "." and "..".
 *
 * @param input - What the user typed.
 * @returns The owner and repo, or null if the input is not a plain repo URL.
 * @example
 * parseGithubRepo("https://github.com/OWASP/NodeGoat.git"); // { owner: "OWASP", repo: "NodeGoat" }
 * parseGithubRepo("https://github.com/OWASP/NodeGoat/tree/master"); // null
 */
export function parseGithubRepo(input: string): GithubRepoRef | null {
  const raw: string = input.trim();
  // The URL parser silently resolves "/a/../b" to "/b". Refuse such input
  // instead, so what is scanned is always what the user typed.
  if (/\/\.{1,2}(\/|$)/.test(raw)) return null;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }

  if (url.protocol !== "https:" || url.hostname !== "github.com" || url.port !== "") return null;
  if (url.username !== "" || url.password !== "" || url.search !== "" || url.hash !== "") return null;

  // "/OWASP/NodeGoat/" -> ["OWASP", "NodeGoat"], each checked as a plain name below.
  const parts: readonly string[] = url.pathname.split("/").filter((p: string): boolean => p !== "");
  if (parts.length !== 2) return null;

  const owner: string = parts[0] ?? "";
  const repo: string = (parts[1] ?? "").replace(/\.git$/, "");

  if (!OWNER_RE.test(owner) || !REPO_RE.test(repo)) return null;
  if (repo === "." || repo === "..") return null;

  return { owner, repo };
}

/**
 * The canonical repo URL that is stored as the scan target.
 * Two spellings of the same repo (".git", trailing "/") become one, so
 * "replace older scans of the same target" still works.
 *
 * @param ref - A repo from {@link parseGithubRepo}.
 * @returns `https://github.com/<owner>/<repo>`.
 * @example
 * toRepoUrl({ owner: "OWASP", repo: "NodeGoat" }); // "https://github.com/OWASP/NodeGoat"
 */
export function toRepoUrl(ref: GithubRepoRef): string {
  return `https://github.com/${ref.owner}/${ref.repo}`;
}
