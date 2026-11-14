import Link from "next/link";
import { formatScanDate } from "@/lib/format";
import type { ScanSummary } from "@/types/scan";
import styles from "./RecentScanCard.module.css";

const SEVERITIES = [
  { key: "high", label: "High" },
  { key: "medium", label: "Medium" },
  { key: "low", label: "Low" },
] as const;

export default function RecentScanCard({ scan }: { scan: ScanSummary }) {
  const total = scan.counts.high + scan.counts.medium + scan.counts.low;
  const allSolved = total > 0 && scan.solved === total;

  return (
    <Link href={`/scans/${scan.id}`} className={styles.card}>
      <div className={styles.head}>
        <span className={styles.site}>{scan.site}</span>
        <span className={`${styles.pill} ${scan.type === "heavy" ? styles.heavy : styles.light}`}>
          {scan.type === "heavy" ? "Full" : "Quick"}
        </span>
      </div>
      <time className={styles.date} dateTime={scan.finishedAt}>
        {formatScanDate(scan.finishedAt)}
      </time>

      <dl className={styles.counts}>
        {SEVERITIES.map(({ key, label }) => (
          <div key={key}>
            <dt className={styles.countLabel}>{label}</dt>
            <dd className={`${styles.count} ${styles[key]}`}>{scan.counts[key]}</dd>
          </div>
        ))}
      </dl>

      <p className={styles.solved}>
        {total === 0 ? "Clean ✓" : `${scan.solved} of ${total} solved${allSolved ? " ✓" : ""}`}
      </p>
    </Link>
  );
}
