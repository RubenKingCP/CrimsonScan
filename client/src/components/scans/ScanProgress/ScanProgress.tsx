// client/src/components/scans/ScanProgress/ScanProgress.tsx
// TO READ: SERVER component (no "use client", no state, no useEffect).
// It only draws what getScanProgress() computed. The page's <ScanPoller> calls
// router.refresh(), the server renders this again with the new phase, and the
// CSS transition on the bar's width makes the jump look smooth.
import type { ScanPhase, ScanStatus, ScanType } from "@/types/scan";
import { getScanProgress, type ScanProgress as Progress, type StepState } from "@/lib/scanProgress";
import styles from "./ScanProgress.module.css";

type ScanProgressProps = {
  readonly type: ScanType;
  readonly phase: ScanPhase | undefined;
  readonly status: ScanStatus;
};

/** CSS class per step state. */
const STATE_CLASS: Readonly<Record<StepState, string>> = {
  done: styles.done ?? "",
  current: styles.current ?? "",
  todo: styles.todo ?? "",
};

/**
 * Progress bar plus the list of steps for a running scan.
 *
 * @example
 * <ScanProgress type="standard" phase="crawl" status="in_progress" />
 */
export default function ScanProgress({ type, phase, status }: ScanProgressProps): React.JSX.Element {
  const { percent, label, steps }: Progress = getScanProgress(type, phase, status);

  return (
    <section className={styles.box} aria-label="Scan progress">
      <div className={styles.top}>
        {/* role="status": screen readers announce the new step after each refresh */}
        <span role="status">{label}…</span>
        <span className={styles.pct}>{percent}%</span>
      </div>

      <div
        className={styles.bar}
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={`${label}, ${percent}%`}
      >
        <span style={{ width: `${percent}%` }} />
      </div>

      <ol className={styles.steps}>
        {steps.map((step) => (
          <li
            key={step.phase}
            className={`${styles.step} ${STATE_CLASS[step.state]}`}
            aria-current={step.state === "current" ? "step" : undefined}
          >
            {step.label}
          </li>
        ))}
      </ol>

      <p className={styles.hint}>This page updates by itself.</p>
    </section>
  );
}
