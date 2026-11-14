export type ScanType = "light" | "heavy";

export type SeverityCounts = { high: number; medium: number; low: number };

export type ScanSummary = {
  id: string;
  site: string;
  type: ScanType;
  finishedAt: string; // ISO date
  counts: SeverityCounts;
  solved: number;
};

export type DashboardStats = {
  totalFindings: number;
  sites: number;
  solved: number;
  open: SeverityCounts;
  topIssue: { code: string; title: string; count: number; slug: string };
};
