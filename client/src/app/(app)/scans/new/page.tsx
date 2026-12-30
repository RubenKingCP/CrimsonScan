// client/src/app/(app)/scans/new/page.tsx

"use client";

import NewScanForm from "@/components/scans/NewScanForm";
import styles from "./page.module.css";

/** "New scan" page: heading + the client-side form. */
export default function NewScanPage(): React.JSX.Element {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>New scan</h1>
      <p className={styles.sub}>Enter your site or a public GitHub repo, and choose how deep we should look.</p>
      <NewScanForm />
    </div>
  );
}
