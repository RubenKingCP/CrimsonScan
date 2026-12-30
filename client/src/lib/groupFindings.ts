// client/src/lib/groupFindings.ts
// TO READ: pure helper (no React, no fetch) that folds identical findings into
// one group, so a scan with 9 reflected XSS hits shows ONE row with "9 places".
import type { Finding, FindingStatus } from "@/types/findings";
import type { Severity } from "@/types/stats";

/** The finding fields grouping needs. Pick keeps callers free to pass full Findings. */
export type GroupableFinding = Pick<Finding, "_id" | "ruleId" | "title" | "severity" | "status" | "url">;

/** One row of the grouped table: the shared problem plus every place it was found. */
export type FindingGroup<T extends GroupableFinding = GroupableFinding> = {
  /** Stable React key: ruleId + title + severity. */
  readonly key: string;
  readonly ruleId: string;
  readonly title: string;
  readonly severity: Severity;
  /** Members in the order they arrived (never empty). */
  readonly findings: readonly [T, ...T[]];
  /** How many members have each status. */
  readonly statusCounts: Readonly<Record<FindingStatus, number>>;
};

/**
 * Same check (ruleId), same matcher (title) and same severity = same problem.
 * The URL is left out on purpose: that is what differs between members.
 */
function groupKey(f: GroupableFinding): string {
  return `${f.ruleId}|${f.title}|${f.severity}`;
}

/**
 * Groups findings that describe the same problem at different URLs.
 * Groups keep the order in which their first member appears, so sort the input
 * first if you want a sorted table.
 *
 * @param findings - findings of ONE scan, in display order
 * @returns one group per distinct ruleId + title + severity
 *
 * @example
 * const groups = groupFindings([
 *   { _id: "1", ruleId: "reflected-xss", title: "Reflected XSS", severity: "medium", status: "open", url: "/a?q=" },
 *   { _id: "2", ruleId: "reflected-xss", title: "Reflected XSS", severity: "medium", status: "closed", url: "/b?q=" },
 * ]);
 * // groups.length === 1
 * // groups[0].findings.length === 2
 * // groups[0].statusCounts -> { open: 1, closed: 1, ignored: 0 }
 */
export function groupFindings<T extends GroupableFinding>(findings: readonly T[]): FindingGroup<T>[] {
  // Map keeps insertion order, so the first member decides the group's position.
  const byKey = new Map<string, [T, ...T[]]>();

  for (const f of findings) {
    const key: string = groupKey(f);
    const members: [T, ...T[]] | undefined = byKey.get(key);
    if (members === undefined) byKey.set(key, [f]);
    else members.push(f);
  }

  return Array.from(byKey, ([key, members]): FindingGroup<T> => {
    const [first] = members;
    return {
      key,
      ruleId: first.ruleId,
      title: first.title,
      severity: first.severity,
      findings: members,
      statusCounts: countStatuses(members),
    };
  });
}

/**
 * Counts how many findings have each status.
 *
 * @param findings - any findings
 * @returns a count for every status (0 when none)
 *
 * @example
 * countStatuses([{ status: "open" }, { status: "open" }, { status: "ignored" }]);
 * // -> { open: 2, closed: 0, ignored: 1 }
 */
export function countStatuses(
  findings: readonly Pick<GroupableFinding, "status">[],
): Readonly<Record<FindingStatus, number>> {
  const counts: Record<FindingStatus, number> = { open: 0, closed: 0, ignored: 0 };
  for (const f of findings) counts[f.status] += 1;
  return counts;
}
