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
  readonly counts: {
    readonly critical: number;
    readonly high: number;
    readonly medium: number;
    readonly low: number;
  };
};