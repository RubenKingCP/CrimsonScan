// Shown INSTANTLY while a (wiki) page (OWASP guide) is still rendering.
// Shape mirrors /learn: eyebrow + title + lead, then a list of category rows.
import type { ReactElement } from "react";
import styles from "./loading.module.css";

const ROWS = [0, 1, 2, 3, 4, 5] as const;

/** Skeleton for the OWASP guide pages under (wiki). */
export default function WikiLoading(): ReactElement {
  return (
    <main className={styles.page} role="status" aria-busy="true">
      <span className={styles.srOnly}>Loading…</span>

      <div className={`${styles.box} ${styles.eyebrow}`} aria-hidden="true" />
      <div className={`${styles.box} ${styles.title}`} aria-hidden="true" />
      <div className={`${styles.box} ${styles.lead}`} aria-hidden="true" />

      <div className={styles.list} aria-hidden="true">
        {ROWS.map((i) => (
          <div key={i} className={styles.row}>
            <div className={`${styles.box} ${styles.code}`} />
            <div className={styles.body}>
              <div className={`${styles.box} ${styles.name}`} />
              <div className={`${styles.box} ${styles.summary}`} />
            </div>
            <div className={`${styles.box} ${styles.badge}`} />
          </div>
        ))}
      </div>
    </main>
  );
}
