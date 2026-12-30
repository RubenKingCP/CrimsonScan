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

/**
 * How a code finding's repo is read.
 * - public: the browser-facing app can read the lines from raw.githubusercontent.com.
 * - app:    private repo, the lines come from GET /findings/:id/code (our API, through the GitHub App).
 */
export type RepoSource = "public" | "app";

/** PATCH /findings/:id response. */
export type FindingResponse = { readonly finding: Finding };

/** GET /findings/:id response: `repoSource` is null for website findings. */
export type FindingDetailsResponse = FindingResponse & { readonly repoSource: RepoSource | null };

/** One numbered line of code around a finding. */
export type CodeLine = { readonly number: number; readonly text: string; readonly hit: boolean };

/** GET /findings/:id/code response (private repos only). */
export type FindingCodeResponse = { readonly lines: readonly CodeLine[] };