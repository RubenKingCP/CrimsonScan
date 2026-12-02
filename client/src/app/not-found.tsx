// client/src/app/not-found.tsx
import type { Metadata } from "next";
import type { ReactElement } from "react";
import Link from "next/link";
import styles from "./error.module.css";

export const metadata: Metadata = {
  title: "Not found · CrimsonScan",
};

/** Global 404 page. */
export default function NotFound(): ReactElement {
  return (
    <main className={styles.wrap}>
      <div className={styles.card}>
        <p className={styles.code} aria-hidden="true">
          404
        </p>
        <h1 className={styles.title}>Page not found</h1>
        <p className={styles.text}>
          This page doesn&apos;t exist, or the scan or finding you were looking for was deleted.
        </p>

        <div className={styles.actions}>
          <Link href="/dashboard" className={styles.button}>
            Go to dashboard
          </Link>
          <Link href="/learn" className={styles.secondary}>
            OWASP guide
          </Link>
        </div>
      </div>
    </main>
  );
}
