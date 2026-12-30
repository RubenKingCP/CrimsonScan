// client/src/components/admin/RemoveHostButton/RemoveHostButton.tsx
// CLIENT component. Same two-step confirm as DeleteScanButton (no window.confirm()).
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { removeAllowedHost } from "@/api/admin";
import { ApiError } from "@/api/error";
import styles from "./RemoveHostButton.module.css";

type RemoveHostButtonProps = {
  readonly id: string;
  readonly hostname: string;
};

/**
 * "Remove" button for one database host: first click asks, second click deletes and refreshes the page.
 * @param props - The row's id and hostname (shown in the question and the accessible name).
 * @returns The button, or the confirm row while asking.
 * @example
 * <RemoveHostButton id="6650f1c2a1b2c3d4e5f60718" hostname="shop.example.com" />
 */
export default function RemoveHostButton({ id, hostname }: RemoveHostButtonProps): React.JSX.Element {
  const router = useRouter();
  const [confirming, setConfirming] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRemove(): Promise<void> {
    setError(null);
    setLoading(true);
    try {
      await removeAllowedHost(id); // 204 -> no body
      router.refresh(); // the server page re-fetches the list without this row
    } catch (err: unknown) {
      // 404 = someone else already removed it, 403 = no longer an admin
      setError(err instanceof ApiError ? err.message : "Could not remove the host. Please try again.");
      setLoading(false);
      setConfirming(false);
    }
  }

  return (
    <div className={styles.wrap}>
      {confirming ? (
        <div className={styles.row}>
          <span className={styles.ask}>Remove {hostname}?</span>
          <button type="button" className={styles.secondary} onClick={() => setConfirming(false)} disabled={loading}>
            Cancel
          </button>
          <button type="button" className={styles.danger} onClick={handleRemove} disabled={loading}>
            {loading ? "Removing…" : "Yes, remove"}
          </button>
        </div>
      ) : (
        <button
          type="button"
          className={styles.secondary}
          onClick={() => setConfirming(true)}
          aria-label={`Remove ${hostname}`}
        >
          Remove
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
