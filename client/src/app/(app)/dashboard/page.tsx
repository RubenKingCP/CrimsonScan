// client/src/app/(app)/dashboard/page.tsx
import Link from "next/link";
import StatCard from "@/components/dashboard/StatCard";
import TopIssueCard from "@/components/dashboard/TopIssueCard";
import RecentScanCard from "@/components/dashboard/RecentScanCard";
import GithubBanner from "@/components/dashboard/GithubBanner";
import { serverFetch } from "@/api/server";
import { getDashboardStats } from "@/api/server/stats";
import { listScans } from "@/api/server/scans";
import type { MeResponse } from "@/api/auth";
import { firstName, sumCounts } from "@/lib/format";
import styles from "./page.module.css";

/** Dashboard: greeting, finding stats and the 5 most recent scans (server-rendered). */
export default async function DashboardPage() {
  const [{ user }, stats, { scans }] = await Promise.all([
    serverFetch<MeResponse>("/auth/me"),
    getDashboardStats(),
    listScans(1, 5),
  ]);

  const first: string = firstName(user.name);

  const open: number = sumCounts(stats.open);
  const closed: number = sumCounts(stats.closed);
  const total: number = open + closed;
  const solvedPct: number = total > 0 ? Math.round((closed / total) * 100) : 0;

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Hi, {first}</h1>
      <p className={styles.sub}>Here’s the big picture for all your sites.</p>

      <div className={styles.stats}>
        <StatCard label="Total findings" value={total}>
          across {stats.totalScans} {stats.totalScans === 1 ? "scan" : "scans"}
        </StatCard>

        <StatCard label="Solved" value={closed} tone="ok">
          <div
            className={styles.bar}
            role="progressbar"
            aria-valuenow={solvedPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${solvedPct}% solved`}
          >
            <span style={{ width: `${solvedPct}%` }} />
          </div>
        </StatCard>

        <StatCard label="Open" value={open}>
          <span className={styles.split}>
            <b className={styles.high}>{stats.open.critical + stats.open.high}</b> critical/high ·{" "}
            <b className={styles.medium}>{stats.open.medium}</b> medium ·{" "}
            <b className={styles.low}>{stats.open.low}</b> low
          </span>
        </StatCard>

        {/* topIssue is null when there are no open findings */}
        {stats.topIssue !== null && <TopIssueCard {...stats.topIssue} />}
      </div>

      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>Recent scans</h2>
        <Link href="/scans" className={styles.allLink}>
          All scans →
        </Link>
      </div>

      {scans.length > 0 ? (
        <div className={styles.scans}>
          {scans.map((scan) => (
            <RecentScanCard key={scan._id} scan={scan} />
          ))}
        </div>
      ) : (
        <div className={styles.empty}>
          <p>No scans yet.</p>
          <Link href="/scans/new" className={styles.allLink}>
            Run your first scan →
          </Link>
        </div>
      )}

      <GithubBanner />
    </div>
  );
}
