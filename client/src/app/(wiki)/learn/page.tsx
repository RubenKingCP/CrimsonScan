// client/src/app/(app)/learn/page.tsx
// TO READ: static SERVER component. No fetch, no state: it only maps the OWASP_TOP_10 array.
//  - Each row is a <Link> to /learn/<slug> (the detail page in [slug]/page.tsx).
//  - metadata = the browser tab title for this page.
import Link from "next/link";
import type { Metadata } from "next";
import type { ReactElement } from "react";
import { COVERAGE_LABEL, OWASP_TOP_10 } from "@/lib/owasp";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "OWASP guide · CrimsonScan",
};

/** /learn: the OWASP Top 10 as a clickable list. */
export default function LearnPage(): ReactElement {
  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <p className={styles.eyebrow}>OWASP Top 10 · 2025</p>
        <h1 className={styles.title}>OWASP guide</h1>
        <p className={styles.lead}>
          The ten most common web security risks, explained simply. Pick one to see what it is, a vulnerable and a
          fixed code example, and what CrimsonScan can check for it.
        </p>
      </header>

      <ol className={styles.list}>
        {OWASP_TOP_10.map((category) => (
          <li key={category.code}>
            <Link href={`/learn/${category.slug}`} className={styles.item}>
              <span className={styles.code}>{category.code}</span>

              <span className={styles.body}>
                <span className={styles.name}>{category.name}</span>
                <span className={styles.summary}>{category.summary}</span>
              </span>

              <span className={`${styles.coverage} ${styles[category.coverage]}`}>
                {COVERAGE_LABEL[category.coverage]}
              </span>

              <span className={styles.arrow} aria-hidden="true">
                →
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </main>
  );
}
