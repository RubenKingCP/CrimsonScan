// client/src/components/scans/StatusBadge/StatusBadge.tsx
// TO READ: a small presentational component (no state, no "use client" needed).
import type { ScanStatus } from "@/types/scan";
import styles from "./StatusBadge.module.css";

type StatusBadgeProps = {
  readonly status: ScanStatus;
};

/*
 * Record<ScanStatus, ...> = "one entry for EVERY member of the union".
 * If you add a status to ScanStatus and forget it here, TypeScript errors.
 * ASSUMPTION: ScanStatus = "queued" | "running" | "done" | "failed".
 * Rename the keys to match YOUR server model's enum.
 */
const STATUS_UI: Readonly<Record<ScanStatus, { readonly label: string; readonly className: string }>> = {
  pending: { label: "Pending", className: styles.queued ?? "" },
  in_progress: { label: "In Progress", className: styles.running ?? "" },
  completed: { label: "Completed", className: styles.done ?? "" },
  failed: { label: "Failed", className: styles.failed ?? "" },
};

/** Coloured pill showing a scan's status. */
export default function StatusBadge({ status }: StatusBadgeProps): React.JSX.Element {
  const { label, className } = STATUS_UI[status];
  return <span className={`${styles.badge} ${className}`}>{label}</span>;
}
