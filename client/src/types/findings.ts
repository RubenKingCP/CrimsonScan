import type { Severity, SeverityCounts } from "./stats";

export type FindingStatus = "open" | "closed" | "ignored";

export type ScannerType = "nuclei" | "zap" | "semgrep";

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

    // Code scans (semgrep): where in the repo. `url` is then a GitHub permalink pinned to a commit.
    readonly filePath?: string;
    readonly lineNumber?: number;
    readonly endLineNumber?: number;

    readonly status: FindingStatus;
    readonly createdAt: string;
    readonly updatedAt: string;
}

export type FindingSummary = Pick<Finding, "_id" | "ruleId" | "title" | "severity" | "status" | "createdAt" | "updatedAt">;

export type FindingResponse = { readonly finding: Finding };