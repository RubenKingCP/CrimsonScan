import type { SeverityCounts } from "./stats";
import type { Finding } from "./findings";

/**
 * Every status a scan can be in. Must match the server's SCAN_STATUSES.
 * Kept as a const array so the UI can loop over it (filters, badges).
 */
export const SCAN_STATUSES = ["pending", "in_progress", "completed", "failed"] as const;

/** "pending" | "in_progress" | "completed" | "failed" */
export type ScanStatus = (typeof SCAN_STATUSES)[number];

/**
 * Scan types the API accepts. Must match the server's SCAN_TYPES.
 * - light:    curated nuclei checks on the base URL (~1 min)
 * - standard: light + katana crawl + nuclei -dast (~3-5 min)
 * - code:     Semgrep on a public GitHub repo (~1 min)
 */
export const SCAN_TYPES = ["light", "standard", "code"] as const;

/** "light" | "standard" | "code" (derived from SCAN_TYPES, never written twice) */
export type ScanType = (typeof SCAN_TYPES)[number];

/**
 * UI text per scan type (badge + new-scan form).
 * `satisfies` makes TS complain if a type is added to SCAN_TYPES but not here.
 */
export const SCAN_TYPE_LABELS = {
  light: { label: "Light", hint: "Quick check (~1 min)" },
  standard: { label: "Standard", hint: "Crawls the site and fuzzes its parameters (~3-5 min)" },
  code: { label: "Code", hint: "Reads a public GitHub repo's code with Semgrep (~1 min)" },
} as const satisfies Record<ScanType, { readonly label: string; readonly hint: string }>;

/** A scan as the API returns it (JSON: ids and dates are strings). */
export type Scan = {
  readonly _id: string;
  readonly userId: string;
  readonly target: string;
  readonly type: ScanType;
  readonly status: ScanStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
  /** Set when the runner picks the scan up. */
  readonly startedAt?: string;
  /** Set when the scan completes or fails. */
  readonly finishedAt?: string;
  /** Only on failed scans. */
  readonly error?: string;
  readonly counts: SeverityCounts;
  /** Code scans only. `sha` = the commit that was scanned, once the scan started. */
  readonly repo?: { readonly owner: string; readonly name: string; readonly sha?: string };
  /** Website scans only: the code scan its findings were last linked to. */
  readonly linkedCodeScanId?: string;
};

/** One row of the scans list (dashboard + scans table). Matches the server's .select(). */
export type ScanListRow = Pick<Scan, "_id" | "target" | "type" | "status" | "createdAt" | "counts">;

/** GET /scans?page=N response. */
export type ScanPage = {
  readonly scans: readonly ScanListRow[];
  readonly hasNextPage: boolean;
  readonly page: number;
};

/** GET /scans/:id response: the scan plus its findings. */
export type ScanDetails = {
  readonly scan: Scan;
  readonly findings: readonly Finding[];
};

/** POST /scans/:id/code-link 200 response. */
export type CodeLinkResponse = {
  readonly linkedFindings: number;
  readonly totalFindings: number;
};

/** POST /scans 201 response. */
export type CreateScanResponse = {
  readonly message: string;
  readonly scanId: string;
};