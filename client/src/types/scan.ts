import type { SeverityCounts } from "./stats";
import type { Finding } from "./findings";

export type ScanStatus = "pending" | "in_progress" | "completed" | "failed";

export type ScanType = "light" | "heavy";

export type Scan = {
  readonly _id: string;
  readonly userId: string;
  readonly target: string;
  readonly type: ScanType;
  readonly status: ScanStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly startedAt?: string;
  readonly finishedAt?: string;
  readonly error?: string;
  readonly counts: SeverityCounts;
};

export type ScanListRow = Pick<Scan, "_id" | "target" | "type" | "status" | "createdAt" | "counts">;

export type ScanPage = { 
    readonly scans: readonly ScanListRow[]; 
    readonly hasNextPage: boolean; 
    readonly page: number;
};  

export type ScanDetails = {
    readonly scan: Scan;
    readonly findings: readonly Finding[];
};

export type CreateScanResponse = {
    readonly message: string;
    readonly scanId: string;
};