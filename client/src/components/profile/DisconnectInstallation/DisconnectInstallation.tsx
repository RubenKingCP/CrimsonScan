"use client";

import { useState } from "react";
import type { ReactElement } from "react";
import { useRouter } from "next/navigation";
import { disconnectInstallation } from "@/api/githubApp";
import { ApiError } from "@/api/error";
import styles from "./DisconnectInstallation.module.css";

type DisconnectInstallationProps = {
  readonly installationId: number;
  readonly accountLogin: string;
};

/** "Disconnect" button for one GitHub account. The server page re-reads the list after it. */
export default function DisconnectInstallation({ installationId, accountLogin }: DisconnectInstallationProps): ReactElement {
  const router = useRouter();
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  async function disconnect(): Promise<void> {
    setLoading(true);
    setError(null);
    try {
      await disconnectInstallation(installationId);
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <span className={styles.wrap}>
      <button
        type="button"
        className={styles.button}
        onClick={disconnect}
        disabled={loading}
        aria-label={`Disconnect ${accountLogin}`}
      >
        {loading ? "Disconnecting…" : "Disconnect"}
      </button>
      {error !== null && (
        <span role="alert" className={styles.error}>
          {error}
        </span>
      )}
    </span>
  );
}
