import path from "node:path";
import type { ParsedFinding, Severity } from "../types/findings.js";
import type { GithubRepoRef } from "../utils/githubRepo.js";
import type { SemgrepResult } from "./semgrep.js";

/** The exact commit that was scanned, for permalinks. */
export type ScannedCommit = GithubRepoRef & { readonly sha: string };

/** At most this many findings are stored for one code scan (most severe first). */
export const MAX_CODE_FINDINGS = 300;

/**
 * Semgrep severity -> ours. INFO (and anything unknown) is left out:
 * on NodeGoat those were style/correctness notes, not security problems.
 * The new LOW..CRITICAL names are mapped too, for rules that use them.
 */
const SEVERITY_MAP: Readonly<Record<string, Severity>> = {
  ERROR: "high",
  WARNING: "medium",
  CRITICAL: "critical",
  HIGH: "high",
  MEDIUM: "medium",
  LOW: "low",
};

/** Sort key: critical first. */
const SEVERITY_RANK: Readonly<Record<Severity, number>> = { critical: 0, high: 1, medium: 2, low: 3 };

/**
 * Makes a Semgrep path safe to store and to put in a link.
 * Semgrep ran with cwd = the repo, so paths are relative; anything absolute
 * or leaving the repo ("../") is dropped.
 *
 * @param raw - `path` from the Semgrep result.
 * @returns A clean relative POSIX path, or null if it is not inside the repo.
 * @example
 * cleanRepoPath("./app/routes/index.js"); // "app/routes/index.js"
 * cleanRepoPath("../etc/passwd"); // null
 */
export function cleanRepoPath(raw: string): string | null {
  if (raw.includes("\\") || raw.includes("\0")) return null;
  const p: string = path.posix.normalize(raw);
  if (p.startsWith("/") || p === ".." || p.startsWith("../") || p === ".") return null;
  return p;
}

/**
 * "ogr.javascript.lang.security.audit.code-string-concat" -> "code-string-concat".
 * Semgrep puts the rules folder's path in front of the id, and that path is
 * different on the PC and in Docker; the last part is the rule's real name.
 *
 * @param checkId - `check_id` from Semgrep.
 * @returns The rule's own name.
 * @example
 * shortRuleId("opt.rules.javascript.express.security.audit.express-open-redirect"); // "express-open-redirect"
 */
export function shortRuleId(checkId: string): string {
  return checkId.split(".").at(-1) ?? checkId;
}

/**
 * "code-string-concat" -> "Code string concat".
 *
 * @param ruleId - A short rule id.
 * @returns A readable title.
 * @example
 * ruleTitle("express-open-redirect"); // "Express open redirect"
 */
export function ruleTitle(ruleId: string): string {
  const words: string = ruleId.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * First CWE id in the rule's metadata, e.g. "CWE-95: Improper ..." -> "CWE-95".
 *
 * @param cwe - `extra.metadata.cwe` (a string or a list).
 * @returns "CWE-<n>", or undefined if there is none.
 * @example
 * firstCwe(["CWE-601: URL Redirection to Untrusted Site"]); // "CWE-601"
 */
export function firstCwe(cwe: string | readonly string[] | undefined): string | undefined {
  const first: string | undefined = typeof cwe === "string" ? cwe : cwe?.[0];
  return first?.match(/^CWE-\d+/i)?.[0].toUpperCase();
}

/**
 * GitHub permalink to the lines, pinned to the scanned commit.
 * Each path part is URL-encoded, so a file called "a#b.js" can't break the link.
 *
 * @param commit - Owner, repo and SHA.
 * @param filePath - A path from {@link cleanRepoPath}.
 * @param start - First line.
 * @param end - Last line.
 * @returns e.g. "https://github.com/OWASP/NodeGoat/blob/<sha>/app/routes/contributions.js#L32-L34".
 * @example
 * permalink({ owner: "o", repo: "r", sha: "abc" }, "a.js", 3, 3); // "https://github.com/o/r/blob/abc/a.js#L3"
 */
export function permalink(commit: ScannedCommit, filePath: string, start: number, end: number): string {
  const encoded: string = filePath.split("/").map(encodeURIComponent).join("/");
  const lines: string = end > start ? `#L${start}-L${end}` : `#L${start}`;
  return `https://github.com/${commit.owner}/${commit.repo}/blob/${commit.sha}/${encoded}${lines}`;
}

/**
 * Turns Semgrep results into CrimsonScan findings.
 * Keeps only rules with `metadata.category: security` and severity above INFO.
 * Stores WHERE the problem is (path, lines, permalink), never the code itself:
 * the UI reads the lines from GitHub when it shows a finding.
 *
 * @param results - From runSemgrep.
 * @param commit - The scanned commit.
 * @returns Findings, most severe first, at most {@link MAX_CODE_FINDINGS}.
 * @example
 * toCodeFindings(results, { owner: "OWASP", repo: "NodeGoat", sha });
 */
export function toCodeFindings(results: readonly SemgrepResult[], commit: ScannedCommit): ParsedFinding[] {
  const findings: ParsedFinding[] = results.flatMap((r: SemgrepResult): ParsedFinding[] => {
    // Only security rules: the rule packs also hold style rules ("jsx-not-internationalized"),
    // which flooded a real Next.js repo with 150+ "medium" findings.
    if (r.extra.metadata?.category !== "security") return [];
    const severity: Severity | undefined = SEVERITY_MAP[r.extra.severity.toUpperCase()];
    const filePath: string | null = cleanRepoPath(r.path);
    if (severity === undefined || filePath === null) return [];

    const start: number = r.start.line;
    const end: number = Math.max(r.end.line, start);
    const ruleId: string = shortRuleId(r.check_id);
    const cweId: string | undefined = firstCwe(r.extra.metadata?.cwe);

    return [
      {
        scanner: "semgrep",
        ruleId,
        title: ruleTitle(ruleId),
        severity,
        description: r.extra.message.trim() || ruleTitle(ruleId),
        url: permalink(commit, filePath, start, end),
        filePath,
        lineNumber: start,
        endLineNumber: end,
        ...(cweId !== undefined && { cweId }),
      },
    ];
  });

  // Stable sort: same severity keeps Semgrep's order (by file, then line).
  return findings
    .sort((a: ParsedFinding, b: ParsedFinding): number => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])
    .slice(0, MAX_CODE_FINDINGS);
}
