import Link from "next/link";
import { formatScanDate, sumCounts } from "@/lib/format";
import type { ScanListRow } from "@/types/scan";
import styles from "./RecentScanCard.module.css";
import { SCAN_TYPE_LABELS } from "@/types/scan";

const SEVERITIES = [
  { key: "critical", label: "Critical" },
  { key: "high", label: "High" },
  { key: "medium", label: "Medium" },
  { key: "low", label: "Low" },
] as const;

export default function RecentScanCard({ scan }: { scan: ScanListRow }) {
  const total = sumCounts(scan.counts);

  return (
    <Link href={`/scans/${scan._id}`} className={styles.card}>
      <div className={styles.head}>
        <span className={styles.site}>{scan.target}</span>
        <span className={`${styles.pill} ${styles[scan.type]}`}>
          {SCAN_TYPE_LABELS[scan.type].label}
        </span>
      </div>
      <time className={styles.date} dateTime={scan.createdAt}>
        {formatScanDate(scan.createdAt)}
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
        {total === 0 ? "Clean ✓" : `${total} ${total === 1 ? "finding" : "findings"}`}
      </p>
    </Link>
  );
}
