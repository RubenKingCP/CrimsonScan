// client/src/components/findings/FindingStatusControl/FindingStatusControl.tsx
// Markup + CSS are complete. The LOGIC is a skeleton: fill in the 4 TODOs.
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateFindingStatus } from "@/api/findings";
import { ApiError } from "@/api/error";
import type { FindingStatus } from "@/types/findings";
import styles from "./FindingStatusControl.module.css";

type StatusOption = {
  readonly value: FindingStatus;
  readonly label: string;
  readonly className: string;
};

const OPTIONS: readonly StatusOption[] = [
  { value: "open", label: "Open", className: styles.open ?? "" },
  { value: "closed", label: "Mark as fixed", className: styles.closed ?? "" },
  { value: "ignored", label: "Ignore", className: styles.ignored ?? "" },
] as const;

type FindingStatusControlProps = {
  readonly findingId: string;
  readonly status: FindingStatus;
};

/** Open / fixed / ignored buttons. The server page owns the status; this only asks to change it. */
export default function FindingStatusControl({ findingId, status }: FindingStatusControlProps) {
  const router = useRouter();
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  async function change(next: FindingStatus): Promise<void> {
    setLoading(true);
    setError(null);
    try {
      await updateFindingStatus(findingId, next);
      router.refresh();
    } catch (err: unknown) {
      
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.group} role="group" aria-label="Finding status">
        {OPTIONS.map((o) => {
          const active: boolean = o.value === status;
          return (
            <button
              key={o.value}
              type="button"
              className={`${styles.btn} ${active ? `${styles.active} ${o.className}` : ""}`}
              aria-pressed={active}
              disabled={loading || active}
              onClick={() => void change(o.value)}
            >
              {o.label}
            </button>
          );
        })}
      </div>
      {loading && <span className={styles.saving}>Saving…</span>}
      {error !== null && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
