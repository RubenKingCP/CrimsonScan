// client/src/app/(app)/error.tsx
"use client";

import type { ReactElement } from "react";
import Link from "next/link";
import styles from "./error.module.css";

type AppErrorProps = {
  readonly error: Error & { readonly digest?: string }; // digest: id Next uses to match server logs
  readonly reset: () => void; // re-renders the segment (retries the failed render)
};

/** Shown when a page under (app) throws, e.g. Express is down or answers 5xx. */
export default function AppError({ error, reset }: AppErrorProps): ReactElement {
  return (
    <div className={styles.wrap}>
      <div className={styles.card} role="alert">
        <p className={styles.code} aria-hidden="true">
          503
        </p>
        <h1 className={styles.title}>Server unavailable</h1>
        <p className={styles.text}>We couldn&apos;t reach CrimsonScan right now. Please try again in a moment.</p>

        {error.digest !== undefined && <p className={styles.digest}>Error ID: {error.digest}</p>}

        <div className={styles.actions}>
          <button type="button" className={styles.button} onClick={reset}>
            Try again
          </button>
          <Link href="/dashboard" className={styles.secondary}>
            Go to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
