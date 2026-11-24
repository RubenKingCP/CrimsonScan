export type Severity = "critical" | "high" | "medium" | "low";
export type SeverityCounts = Readonly<Record<Severity, number>>;


export type DashboardStats = {
  readonly totalScans: number;
  readonly open: SeverityCounts;
  readonly closed: SeverityCounts;
  readonly topIssue: { readonly ruleId: string; readonly title: string; readonly count: number } | null;
};
