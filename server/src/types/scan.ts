/**
 * Every status a scan can be in.
 * Kept as a const array so Zod / Mongoose / UI can reuse the same list.
 */
export const SCAN_STATUSES = ["pending", "in_progress", "completed", "failed"] as const;

/** "pending" | "in_progress" | "completed" | "failed" */
export type ScanStatus = (typeof SCAN_STATUSES)[number];

/**
 * Scan types the API accepts.
 * - light:    curated nuclei checks on the base URL (~1 min)
 * - standard: light + katana crawl + nuclei -dast on found params (~3-5 min)
 * "heavy" (ZAP) is added back here when it is implemented,
 * so the API never accepts a type it can't run.
 */
export const SCAN_TYPES = ["light", "standard"] as const;

/** "light" | "standard" (derived from SCAN_TYPES, never written twice) */
export type ScanType = (typeof SCAN_TYPES)[number];

/**
 * Steps a scan goes through, in order. Stored on the scan as `phase`
 * so the UI can show a progress bar while it runs.
 * - queued: waiting for the runner
 * - quick:  curated nuclei checks on the base URL (every scan type)
 * - crawl:  katana crawl (standard only)
 * - dast:   nuclei -dast on the crawled URLs (standard only)
 * - saving: findings are being written to the database
 * - done:   finished (completed or failed)
 * A failed scan keeps the phase it failed in, so the UI can say where it stopped.
 */
export const SCAN_PHASES = ["queued", "quick", "crawl", "dast", "saving", "done"] as const;

/** "queued" | "quick" | "crawl" | "dast" | "saving" | "done" */
export type ScanPhase = (typeof SCAN_PHASES)[number];

/** Findings per severity for one scan. */
export type SeverityCounts = {
  readonly critical: number;
  readonly high: number;
  readonly medium: number;
  readonly low: number;
};

/** A scan as the API returns it (JSON: ids and dates are strings). */
export type Scan = {
  readonly _id: string;
  readonly userId: string;
  readonly target: string;
  readonly type: ScanType;
  readonly status: ScanStatus;
  /** Missing on scans created before phases existed. */
  readonly phase?: ScanPhase;
  readonly createdAt: string;
  readonly updatedAt: string;
  /** Set when the worker picks the scan up. */
  readonly startedAt?: string;
  /** Set when the scan completes or fails. */
  readonly finishedAt?: string;
  /** Only on failed scans. */
  readonly error?: string;
  readonly counts: SeverityCounts;
};