// client/src/app/error.tsx
"use client";

import type { ReactElement } from "react";
import Link from "next/link";
import styles from "./error.module.css";

type RootErrorProps = {
  readonly error: Error & { readonly digest?: string };
  readonly reset: () => void;
};

/** Last-resort error page for anything outside (app) pages. Never shows error.message. */
export default function RootError({ error, reset }: RootErrorProps): ReactElement {
  return (
    <main className={styles.wrap}>
      <div className={styles.card} role="alert">
        <p className={styles.code} aria-hidden="true">
          !
        </p>
        <h1 className={styles.title}>Something went wrong</h1>
        <p className={styles.text}>
          This page couldn&apos;t load. Our server may be restarting. Please try again in a moment.
        </p>

        {error.digest !== undefined && <p className={styles.digest}>Error ID: {error.digest}</p>}

        <div className={styles.actions}>
          <button type="button" className={styles.button} onClick={reset}>
            Try again
          </button>
          <Link href="/" className={styles.secondary}>
            Go home
          </Link>
        </div>
      </div>
    </main>
  );
}
