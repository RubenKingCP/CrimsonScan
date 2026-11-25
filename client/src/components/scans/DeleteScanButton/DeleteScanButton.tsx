// client/src/components/scans/DeleteScanButton/DeleteScanButton.tsx
// TO READ: CLIENT component (click events + router). Uses the BROWSER helper deleteScan.
// Two-step confirm in React state instead of window.confirm().
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteScan } from "@/api/scans";
import { ApiError } from "@/api/error";
import styles from "./DeleteScanButton.module.css";

type DeleteScanButtonProps = {
  readonly scanId: string;
  /** true while the scan is running (the API would answer 409 anyway). */
  readonly disabled: boolean;
};

/** "Delete scan" button: first click asks, second click deletes and goes back to /scans. */
export default function DeleteScanButton({ scanId, disabled }: DeleteScanButtonProps): React.JSX.Element {
  const router = useRouter();
  const [confirming, setConfirming] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete(): Promise<void> {
    setError(null);
    setLoading(true);
    try {
      await deleteScan(scanId); // 204 -> no body
      router.push("/scans");
      router.refresh(); // make sure the list is re-fetched without the deleted scan
    } catch (err: unknown) {
      // 409 = scan still running, 404 = already gone / not yours
      setError(err instanceof ApiError ? err.message : "Could not delete the scan. Please try again.");
      setLoading(false);
      setConfirming(false);
    }
  }

  return (
    <div className={styles.wrap}>
      {confirming ? (
        <div className={styles.row}>
          <span className={styles.ask}>Delete this scan and its findings?</span>
          <button type="button" className={styles.secondary} onClick={() => setConfirming(false)} disabled={loading}>
            Cancel
          </button>
          <button type="button" className={styles.danger} onClick={handleDelete} disabled={loading}>
            {loading ? "Deleting…" : "Yes, delete"}
          </button>
        </div>
      ) : (
        <button
          type="button"
          className={styles.secondary}
          onClick={() => setConfirming(true)}
          disabled={disabled}
          title={disabled ? "You can delete the scan when it has finished." : undefined}
        >
          Delete scan
        </button>
      )}
      {error !== null && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
