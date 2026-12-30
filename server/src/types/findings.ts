import type { FindingCategory } from "../scanner/findingCategory.js";

export type Severity = "critical" | "high" | "medium" | "low";

export type ParsedFinding = {
  readonly scanner: "nuclei" | "zap";
  readonly ruleId: string;            // nuclei: "template-id"
  readonly title: string;             // nuclei: info.name
  readonly severity: Severity;
  readonly description: string;       // nuclei: info.description ?? info.name
  readonly url: string;               // nuclei: "matched-at"
  readonly cweId?: string;            // nuclei: info.classification["cwe-id"][0]
  readonly recommendation?: string;   // nuclei: info.remediation
  readonly category?: FindingCategory; // from nuclei info.tags, see categorize()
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
    /** A list in JSONL output; older templates/versions may give one comma string. */
    readonly tags?: readonly string[] | string;
  };
  readonly "matched-at"?: string;
  /** Which matcher fired, when a template has several (e.g. which header is missing). */
  readonly "matcher-name"?: string;
}