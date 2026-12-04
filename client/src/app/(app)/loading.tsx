// TO READ — client/src/app/(app)/loading.tsx
// Shown INSTANTLY while any (app) page is still awaiting its data.
import type { ReactElement } from "react";
import styles from "./loading.module.css";

const STAT_BOXES = [0, 1, 2] as const;
const CARD_BOXES = [0, 1] as const;

/** Generic skeleton for every page under (app): title + stat row + two cards. */
export default function AppLoading(): ReactElement {
  return (
    <div className={styles.page} role="status" aria-busy="true">
      <span className={styles.srOnly}>Loading…</span>

      {/* Page title placeholder */}
      <div className={`${styles.box} ${styles.title}`} aria-hidden="true" />

      {/* Row of 3 small stat boxes, like the dashboard */}
      <div className={styles.row} aria-hidden="true">
        {STAT_BOXES.map((i) => (
          <div key={i} className={`${styles.box} ${styles.stat}`} />
        ))}
      </div>

      {/* Two big cards, like a list / table */}
      {CARD_BOXES.map((i) => (
        <div key={i} className={`${styles.box} ${styles.card}`} aria-hidden="true" />
      ))}
    </div>
  );
}
