// Placeholder data until the scans API exists.
// Replace with api<...>("/scans?limit=5") and api<...>("/stats") later.
import type { DashboardStats, ScanSummary } from "@/types/scan";

const today = new Date();
const at = (daysAgo: number, h: number, m: number) => {
  const d = new Date(today);
  d.setDate(d.getDate() - daysAgo);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

export const mockStats: DashboardStats = {
  totalFindings: 47,
  sites: 6,
  solved: 29,
  open: { high: 4, medium: 9, low: 5 },
  topIssue: { code: "A02", title: "Security Misconfiguration", count: 11, slug: "a02-security-misconfiguration" },
};

export const mockRecentScans: ScanSummary[] = [
  { id: "1", site: "my-eshop.gr", type: "heavy", finishedAt: at(0, 14, 20), counts: { high: 3, medium: 4, low: 2 }, solved: 2 },
  { id: "2", site: "portfolio.dev", type: "light", finishedAt: at(1, 19, 5), counts: { high: 0, medium: 2, low: 3 }, solved: 4 },
  { id: "3", site: "booking-api.io", type: "heavy", finishedAt: at(9, 11, 0), counts: { high: 1, medium: 3, low: 0 }, solved: 3 },
  { id: "4", site: "uni-notes.gr", type: "light", finishedAt: at(12, 10, 30), counts: { high: 0, medium: 0, low: 1 }, solved: 1 },
  { id: "5", site: "cafe-menu.app", type: "light", finishedAt: at(17, 9, 15), counts: { high: 0, medium: 0, low: 0 }, solved: 0 },
];
