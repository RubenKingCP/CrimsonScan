"use client"; // error boundaries must be client components

import styles from "./error.module.css";

type AppErrorProps = {
  readonly error: Error & { readonly digest?: string }; // digest: id Next uses to match server logs
  readonly reset: () => void;                            // re-renders the segment (retries the layout)
};

/**
 * Shown when something under (app) throws, e.g. the session check
 * in layout.tsx when Express is down or answers 5xx.
 */
export default function AppError({ error, reset }: AppErrorProps) {
  return (
    <main className={styles.wrap}>
      <h1 className={styles.title}>Server unavailable</h1>
      <p className={styles.text}>
        We couldn't reach CrimsonScan right now. Please try again in a moment.
      </p>
      {error.digest !== undefined && <p className={styles.digest}>Error ID: {error.digest}</p>}
      <button type="button" className={styles.button} onClick={reset}>
        Try again
      </button>
    </main>
  );
}