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
 */
export const SCAN_TYPES = ["light", "standard"] as const;

/** "light" | "standard" (derived from SCAN_TYPES, never written twice) */
export type ScanType = (typeof SCAN_TYPES)[number];

/**
 * UI text per scan type (badge + new-scan form).
 * `satisfies` makes TS complain if a type is added to SCAN_TYPES but not here.
 */
export const SCAN_TYPE_LABELS = {
  light: { label: "Light", hint: "Quick check (~1 min)" },
  standard: { label: "Standard", hint: "Crawls the site and fuzzes its parameters (~3-5 min)" },
} as const satisfies Record<ScanType, { readonly label: string; readonly hint: string }>;

/**
 * Scan types that only old scans in the database still have.
 * The API no longer accepts them, but GET /scans can still return them.
 */
export const LEGACY_SCAN_TYPES = ["heavy"] as const;

/** "heavy" */
export type LegacyScanType = (typeof LEGACY_SCAN_TYPES)[number];

/** Any type a saved scan can have: a current type or a legacy one. */
export type StoredScanType = ScanType | LegacyScanType;

/** Badge text for legacy types. `satisfies` keeps it in sync with LEGACY_SCAN_TYPES. */
const LEGACY_SCAN_TYPE_LABELS = {
  heavy: "Heavy (old)",
} as const satisfies Record<LegacyScanType, string>;

/** Badge text for a type the client does not know at all. */
export const UNKNOWN_SCAN_TYPE_LABEL = "Unknown";

/**
 * Type guard: is `value` a scan type the API accepts today?
 *
 * @param value - Any string, e.g. `scan.type` from the API.
 * @returns true for "light" or "standard".
 * @example
 * isScanType("standard"); // true
 * isScanType("heavy");    // false
 */
export function isScanType(value: string): value is ScanType {
  return (SCAN_TYPES as readonly string[]).includes(value);
}

/**
 * Type guard: is `value` a legacy scan type (old scans only)?
 *
 * @param value - Any string, e.g. `scan.type` from the API.
 * @returns true for "heavy".
 * @example
 * isLegacyScanType("heavy"); // true
 * isLegacyScanType("light"); // false
 */
export function isLegacyScanType(value: string): value is LegacyScanType {
  return (LEGACY_SCAN_TYPES as readonly string[]).includes(value);
}

/**
 * Badge text for a scan's type. Never throws, even for types the client
 * does not know, so one old scan cannot crash the dashboard or scans list.
 *
 * @param type - `scan.type` as the API returned it.
 * @returns "Light", "Standard", "Heavy (old)" or "Unknown".
 * @example
 * getScanTypeLabel("light"); // "Light"
 * getScanTypeLabel("heavy"); // "Heavy (old)"
 * getScanTypeLabel("zap2");  // "Unknown"
 */
export function getScanTypeLabel(type: string): string {
  if (isScanType(type)) return SCAN_TYPE_LABELS[type].label;
  if (isLegacyScanType(type)) return LEGACY_SCAN_TYPE_LABELS[type];
  return UNKNOWN_SCAN_TYPE_LABEL;
}

/** A scan as the API returns it (JSON: ids and dates are strings). */
export type Scan = {
  readonly _id: string;
  readonly userId: string;
  readonly target: string;
  /** Can be a legacy type ("heavy") on old scans: show it with getScanTypeLabel(). */
  readonly type: StoredScanType;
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

/** POST /scans 201 response. */
export type CreateScanResponse = {
  readonly message: string;
  readonly scanId: string;
};