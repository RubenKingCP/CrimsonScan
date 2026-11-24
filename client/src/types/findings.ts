import type { Severity, SeverityCounts } from "./stats";

export type FindingStatus = "open" | "closed" | "ignored";

export type ScannerType = "nuclei" | "zap";

export type Finding = {
    readonly _id: string;
    readonly scanId: string;
    readonly scanner: ScannerType;
    readonly ruleId: string;
    readonly title: string;
    readonly severity: Severity;
    readonly cweId?: string;
    readonly description: string;
    readonly recommendation?: string;
    readonly url: string;

    // Temp fields for GitHub linking
    readonly filePath?: string;
    readonly lineNumber?: number;

    readonly status: FindingStatus;
    readonly createdAt: string;
    readonly updatedAt: string;
}

export type FindingSummary = Pick<Finding, "_id" | "ruleId" | "title" | "severity" | "status" | "createdAt" | "updatedAt">;

export type FindingResponse = { readonly finding: Finding };