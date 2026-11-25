import { Severity } from "@/types/stats";

const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

/** "Today, 14:20" · "Yesterday, 19:05" · "5 Nov" */
export function formatScanDate(iso: string): string {
  const date = new Date(iso);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const diffDays = Math.floor((startOfToday.getTime() - date.getTime()) / 86_400_000) + 1;

  if (date >= startOfToday) return `Today, ${time.format(date)}`;
  if (diffDays === 1) return `Yesterday, ${time.format(date)}`;
  return day.format(date);
}

/** "Maria Konstantinou" -> "MK" */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

export function firstName(name: string): string {
  return name.split(/\s+/)[0] ?? name;
}
/** Total of all severity counts, e.g. open findings across critical..low. */
export function sumCounts(counts: Readonly<Record<Severity, number>>): number {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}

const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/**
 * Formats an ISO date string from the API, e.g. "25 Nov 2026, 14:20".
 *
 * The API sends dates as JSON strings (JSON has no Date type), so the
 * client must turn them back into a Date before formatting.
 * Returns "—" for an invalid string instead of "Invalid Date".
 *
 * @param iso - ISO 8601 date string, e.g. scan.createdAt
 * @returns human-readable date and time
 */
export function formatDate(iso: string): string {
  const date: Date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return Number.isNaN(date.getTime()) ? "—" : dateTime.format(date);
}