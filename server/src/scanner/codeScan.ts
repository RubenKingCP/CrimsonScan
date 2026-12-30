import type { ParsedFinding } from "../types/findings.js";
import { parseGithubRepo } from "../utils/githubRepo.js";
import { getAppRepoInfo, getCommitSha, getPublicRepoInfo } from "./github/repoApi.js";
import { downloadRepo, removeRepoDir } from "./github/repoDownload.js";
import { runSemgrep } from "./semgrep.js";
import { toCodeFindings } from "./semgrepFindings.js";

/** Hooks the runner gives a code scan. */
export type CodeScanHooks = {
  /** Called once the commit is known, before the download (the runner stores it on the scan). */
  readonly onCommit?: (sha: string) => Promise<void>;
  /**
   * Private repos only: returns a fresh installation token (1 hour, read-only, this repo only).
   * Called once at the start of the scan, never stored. Absent = public repo, no token.
   */
  readonly getToken?: () => Promise<string>;
};

/**
 * A code scan, in three separate steps:
 * 1. GitHub: check the repo is public (or get a token for a private one), pin the default branch to a commit SHA.
 * 2. Download: that commit's tarball into a temp folder.
 * 3. Semgrep: read the code, turn the results into findings.
 * The temp folder is deleted in `finally`, also when Semgrep fails.
 *
 * @param target - The stored scan target, `https://github.com/<owner>/<repo>`.
 * @param hooks - Optional callbacks.
 * @returns The findings.
 * @throws {Error} If any step fails (the runner marks the scan as failed).
 * @example
 * const findings = await runCodeScan("https://github.com/OWASP/NodeGoat");
 */
export async function runCodeScan(target: string, hooks: CodeScanHooks = {}): Promise<ParsedFinding[]> {
  // Parsed again, never trusted from the DB: the same strict check as POST /scans.
  const ref = parseGithubRepo(target);
  if (ref === null) throw new Error("Code scan target is not a GitHub repository URL");

  const startedAt: number = Date.now();
  // The token only lives in this function call: it is never written to the DB or logs.
  const token: string | undefined = await hooks.getToken?.();
  const info = token === undefined ? await getPublicRepoInfo(ref) : await getAppRepoInfo(ref, token);
  const sha: string = await getCommitSha(ref, info.defaultBranch, token);
  await hooks.onCommit?.(sha);

  const dir: string = await downloadRepo({ ...ref, sha, ...(token !== undefined && { token }) });
  try {
    console.info(`[code-scan] downloaded ${ref.owner}/${ref.repo}@${sha.slice(0, 7)} in ${Date.now() - startedAt} ms`);
    const results = await runSemgrep(dir);
    const findings: ParsedFinding[] = toCodeFindings(results, { ...ref, sha });
    // Counts only: no code and no file contents in the logs.
    console.info(`[code-scan] semgrep: ${results.length} results -> ${findings.length} findings in ${Date.now() - startedAt} ms`);
    return findings;
  } finally {
    await removeRepoDir(dir);
  }
}
