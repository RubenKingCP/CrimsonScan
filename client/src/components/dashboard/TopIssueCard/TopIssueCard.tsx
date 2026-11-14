import Link from "next/link";
import styles from "./TopIssueCard.module.css";

type Props = { code: string; title: string; count: number; slug: string };

export default function TopIssueCard({ code, title, count, slug }: Props) {
  return (
    <section className={styles.card}>
      <p className={styles.label}>Most common issue</p>
      <p className={styles.title}>
        {code} · {title}
      </p>
      <p className={styles.meta}>
        {count} {count === 1 ? "finding" : "findings"} ·{" "}
        <Link href={`/learn/${slug}`} className={styles.link}>
          learn how to fix it
        </Link>
      </p>
    </section>
  );
}
