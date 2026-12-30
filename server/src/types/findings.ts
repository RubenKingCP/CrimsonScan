export type Severity = "critical" | "high" | "medium" | "low";

/** Every tool that can produce a finding. Shared with the Mongoose enum. */
export const SCANNERS = ["nuclei", "zap", "semgrep"] as const;

/** "nuclei" | "zap" | "semgrep" */
export type Scanner = (typeof SCANNERS)[number];

export type ParsedFinding = {
  readonly scanner: Scanner;
  readonly ruleId: string;            // nuclei: "template-id"
  readonly title: string;             // nuclei: info.name
  readonly severity: Severity;
  readonly description: string;       // nuclei: info.description ?? info.name
  readonly url: string;               // nuclei: "matched-at"
  readonly cweId?: string;            // nuclei: info.classification["cwe-id"][0]
  readonly recommendation?: string;   // nuclei: info.remediation
  // Code scans only (semgrep). Never the code itself: only WHERE it is.
  readonly filePath?: string;         // relative to the repo root, e.g. "app/routes/contributions.js"
  readonly lineNumber?: number;       // first line, 1-based
  readonly endLineNumber?: number;    // last line, 1-based (same as lineNumber for one line)
};

/** One JSONL line from `nuclei -jsonl`. Only the fields we read. */
export interface NucleiResult {
  readonly "template-id": string;
  info: {
    readonly name: string;
    readonly severity: string;
    readonly description?: string;
    readonly remediation?: string;
    readonly classification?: { readonly "cwe-id"?: readonly string[] };
  };
  readonly "matched-at"?: string;
  /** Which matcher fired, when a template has several (e.g. which header is missing). */
  readonly "matcher-name"?: string;
}