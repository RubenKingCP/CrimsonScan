import type { Severity, SeverityCounts } from "./stats";

export type FindingStatus = "open" | "closed" | "ignored";

export type ScannerType = "nuclei" | "zap" | "semgrep";

/** Express methods a linked route can have. Must match the server's ROUTE_METHODS. */
export type RouteMethod = "get" | "post" | "put" | "patch" | "delete" | "all";

/**
 * One "possible cause in code" for a website finding (after linking to a code scan).
 * - handler: the function that answers that URL.
 * - finding: a code finding in that function's files with the same kind of weakness.
 */
export type CodeLink = {
    readonly kind: "handler" | "finding";
    readonly method: RouteMethod;
    readonly routePattern: string;
    readonly filePath: string;
    readonly lineNumber: number;
    readonly endLineNumber: number;
    /** GitHub permalink pinned to the scanned commit. */
    readonly url: string;
    readonly codeFindingId?: string;
    readonly ruleId?: string;
    readonly title?: string;
};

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

    // Website findings linked to a code scan: possible causes in code.
    readonly codeLinks?: readonly CodeLink[];

    readonly status: FindingStatus;
    readonly createdAt: string;
    readonly updatedAt: string;
}

export type FindingSummary = Pick<Finding, "_id" | "ruleId" | "title" | "severity" | "status" | "createdAt" | "updatedAt">;

export type FindingResponse = { readonly finding: Finding };