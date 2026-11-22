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