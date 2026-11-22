export type Severity = "critical" | "high" | "medium" | "low";

export type ParsedFinding = {
  scanner: "nuclei" | "zap";
  ruleId: string;            // nuclei: "template-id"
  title: string;             // nuclei: info.name
  severity: Severity;
  description: string;       // nuclei: info.description ?? info.name
  url: string;               // nuclei: "matched-at"
  cweId?: string;            // nuclei: info.classification["cwe-id"][0]
  recommendation?: string;   // nuclei: info.remediation
};

/** One JSONL line from `nuclei -jsonl`. Only the fields we read. */
export interface NucleiResult {
  "template-id": string;
  info: { name: string; severity: string; description?: string };
  "matched-at"?: string;
  /** Which matcher fired, when a template has several (e.g. which header is missing). */
  "matcher-name"?: string;
}