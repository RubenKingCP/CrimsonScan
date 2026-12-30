import type { ParsedFinding } from "../types/findings.js";
import { parseGithubRepo } from "../utils/githubRepo.js";
import { getCommitSha, getPublicRepoInfo } from "./github/repoApi.js";
import { downloadRepo, removeRepoDir } from "./github/repoDownload.js";
import { runSemgrep } from "./semgrep.js";
import { toCodeFindings } from "./semgrepFindings.js";
import { buildCodeMap } from "./codeMap.js";
import type { CodeRoute } from "../types/codeMap.js";

/** Hooks the runner gives a code scan. */
export type CodeScanHooks = {
  /** Called once the commit is known, before the download (the runner stores it on the scan). */
  readonly onCommit?: (sha: string) => Promise<void>;
  /** Called with the repo's route map (paths and lines only), for linking website findings later. */
  readonly onRoutes?: (routes: readonly CodeRoute[]) => Promise<void>;
};

/**
 * A code scan, in three separate steps:
 * 1. GitHub: check the repo is public, pin the default branch to a commit SHA.
 * 2. Download: that commit's tarball into a temp folder.
 * 3. Semgrep: read the code, turn the results into findings, and build the
 *    route map (rules/crimsonscan-code-map.yaml) for linking website findings to code.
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
  const info = await getPublicRepoInfo(ref);
  const sha: string = await getCommitSha(ref, info.defaultBranch);
  await hooks.onCommit?.(sha);

  const dir: string = await downloadRepo({ ...ref, sha });
  try {
    console.info(`[code-scan] downloaded ${ref.owner}/${ref.repo}@${sha.slice(0, 7)} in ${Date.now() - startedAt} ms`);
    const results = await runSemgrep(dir);
    const findings: ParsedFinding[] = toCodeFindings(results, { ...ref, sha });
    const routes: readonly CodeRoute[] = buildCodeMap(results);
    await hooks.onRoutes?.(routes);
    // Counts only: no code and no file contents in the logs.
    console.info(`[code-scan] semgrep: ${results.length} results -> ${findings.length} findings, ${routes.length} routes in ${Date.now() - startedAt} ms`);
    return findings;
  } finally {
    await removeRepoDir(dir);
  }
}
