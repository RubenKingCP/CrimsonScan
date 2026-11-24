
/** The four severities we store (Nuclei "info" is dropped or promoted to "low"). */
export const SEVERITIES = ["critical", "high", "medium", "low"] as const;
export type Severity = (typeof SEVERITIES)[number];

/** One count per severity, e.g. { critical: 0, high: 1, medium: 2, low: 8 }. */
export type SeverityCounts = Record<Severity, number>;

/** One row from a `$group: { _id: "$severity", count: { $sum: 1 } }` stage. */
export interface SeverityRow {
  _id: string;
  count: number;
}

/** A fresh all-zero counts object. */
export function emptySeverityCounts(): SeverityCounts {
  return { critical: 0, high: 0, medium: 0, low: 0 };
}

/**
 * Turns aggregation rows into a full counts object.
 * `$group` returns NO row for a severity with zero findings,
 * so every severity starts at 0 and only present rows overwrite it.
 * @example toSeverityCounts([{ _id: "low", count: 3 }]) → { critical: 0, high: 0, medium: 0, low: 3 }
 */
export function toSeverityCounts(rows: SeverityRow[]): SeverityCounts {
  const counts = emptySeverityCounts();
  for (const row of rows) {
    // Ignore unexpected values (e.g. old "info" data) instead of adding unknown keys.
    if ((SEVERITIES as readonly string[]).includes(row._id)) {
      counts[row._id as Severity] = row.count;
    }
  }
  return counts;
}

export const SEVERITY_ORDER = { critical: 3, high: 2, medium: 1, low: 0 } as const;