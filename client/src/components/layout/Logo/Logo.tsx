import type { ReactElement } from "react";
import styles from "./Logo.module.css";

/**
 * CrimsonScan mark (a "C" lens with a ruby) and wordmark.
 * The handle and "Crimson" use the parent's text colour; the accent can be
 * overridden with the `--logo-accent` CSS variable (e.g. on dark panels).
 */
export default function Logo(): ReactElement {
  return (
    <>
      <svg className={styles.mark} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <circle className={styles.ring} cx="27" cy="27" r="17" strokeWidth="7"
          strokeLinecap="round" strokeDasharray="85 22" transform="rotate(20 27 27)" />
        <path d="M40.5 40.5 54 54" stroke="currentColor" strokeWidth="7.5" strokeLinecap="round" />
        <path className={styles.ruby} d="M27 15 35 24 27 38 19 24Z" />
      </svg>
      <span>
        Crimson<span className={styles.accent}>Scan</span>
      </span>
    </>
  );
}
