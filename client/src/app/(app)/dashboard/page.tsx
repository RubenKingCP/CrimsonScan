"use client";

import Link from "next/link";
import StatCard from "@/components/dashboard/StatCard";
import TopIssueCard from "@/components/dashboard/TopIssueCard";
import RecentScanCard from "@/components/dashboard/RecentScanCard";
import GithubBanner from "@/components/dashboard/GithubBanner";
import { useMe } from "@/hooks/useMe";
import { firstName } from "@/lib/format";
import { mockRecentScans, mockStats } from "@/mock/mockData";
import styles from "./page.module.css";

export default function DashboardPage() {
  const { user } = useMe();
  const name = user ? firstName(user.name) : null;

  // TODO: swap for real API calls once the scans backend exists.
  const stats = mockStats;
  const scans = mockRecentScans.slice(0, 5);

  const open = stats.open.high + stats.open.medium + stats.open.low;
  const solvedPct = stats.totalFindings ? Math.round((stats.solved / stats.totalFindings) * 100) : 0;

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Hi{name ? `, ${name}` : ""}</h1>
      <p className={styles.sub}>Here’s the big picture for all your sites.</p>

      <div className={styles.stats}>
        <StatCard label="Total findings" value={stats.totalFindings}>
          across {stats.sites} {stats.sites === 1 ? "site" : "sites"}
        </StatCard>

        <StatCard label="Solved" value={stats.solved} tone="ok">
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
            <b className={styles.high}>{stats.open.high}</b> high · <b className={styles.medium}>{stats.open.medium}</b>{" "}
            medium · <b className={styles.low}>{stats.open.low}</b> low
          </span>
        </StatCard>

        <TopIssueCard {...stats.topIssue} />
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
            <RecentScanCard key={scan.id} scan={scan} />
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
