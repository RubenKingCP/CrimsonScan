// client/src/lib/severity.ts
// TO READ: severity helpers shared by the scan detail page and FindingList.
import type { Severity } from "@/types/stats";

/** Display order, most dangerous first. `as const` keeps the exact literal types. */
export const SEVERITY_ORDER = ["critical", "high", "medium", "low"] as const satisfies readonly Severity[];

/** Human label for each severity (Record = TS forces an entry for every member). */
export const SEVERITY_LABEL: Readonly<Record<Severity, string>> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

/**
 * Sort key: critical = 0, high = 1 ... so `a - b` sorts most dangerous first.
 *
 * @param s - a severity
 * @returns its index in SEVERITY_ORDER
 */
export function severityRank(s: Severity): number {
  return SEVERITY_ORDER.indexOf(s);
}
