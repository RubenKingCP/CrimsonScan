"use client";

import { useState } from "react";
import type { ReactElement } from "react";
import { useRouter } from "next/navigation";
import { removeAllowedHost } from "@/api/admin";
import { ApiError } from "@/api/error";
import styles from "./RemoveHostButton.module.css";

type RemoveHostButtonProps = { readonly hostId: string; readonly hostName: string };

/** "Remove" button: first click asks, second click removes the site. */
export default function RemoveHostButton({ hostId, hostName }: RemoveHostButtonProps): ReactElement {
  const router = useRouter();
  const [confirming, setConfirming] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRemove(): Promise<void> {
    setError(null);
    setLoading(true);
    try {
      await removeAllowedHost(hostId);
      router.refresh(); // the row disappears with the new list
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : "Could not remove the site. Please try again.");
      setLoading(false);
      setConfirming(false);
    }
  }

  return (
    <div className={styles.wrap}>
      {confirming ? (
        <div className={styles.row}>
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
          aria-label={`Remove ${hostName}`}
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
