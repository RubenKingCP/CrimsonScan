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
 * - code:     Semgrep on a PUBLIC GitHub repo (target = https://github.com/owner/repo)
 * "heavy" (ZAP) is added back here when it is implemented,
 * so the API never accepts a type it can't run.
 */
export const SCAN_TYPES = ["light", "standard", "code"] as const;

/** "light" | "standard" | "code" (derived from SCAN_TYPES, never written twice) */
export type ScanType = (typeof SCAN_TYPES)[number];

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
/**
 * How a code scan reads its repo.
 * - public: anyone can download it, no token.
 * - app:    private repo, through the user's GitHub App installation (1-hour token, never stored).
 */
export const REPO_SOURCES = ["public", "app"] as const;

/** "public" | "app" */
export type RepoSource = (typeof REPO_SOURCES)[number];
