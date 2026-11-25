import Link from "next/link";
import styles from "./TopIssueCard.module.css";
import type { DashboardStats } from "@/types/stats";

type Props = NonNullable<DashboardStats["topIssue"]>;

export default function TopIssueCard({ title, count}: Props) {
  return (
    <section className={styles.card}>
      <p className={styles.label}>Most common issue</p>
      <p className={styles.title}>
        {title}
      </p>
      <p className={styles.meta}>
        {count} {count === 1 ? "finding" : "findings"} ·{" "}
        <Link href={`/learn`} className={styles.link}>
          learn how to fix it
        </Link>
      </p>
    </section>
  );
}
