// client/src/lib/scanProgress.ts
// TO READ: pure functions (no React) that turn a scan's type + phase into what the
// progress bar shows. Kept apart from the component so the logic can be tested
// and the look can change without touching it.
import { SCAN_PHASES, type ScanPhase, type ScanStatus, type ScanType } from "@/types/scan";

/** Where a step stands compared to the current phase. */
export type StepState = "done" | "current" | "todo";

/** One step of the progress list. */
export type ProgressStep = {
  readonly phase: ScanPhase;
  readonly label: string;
  readonly state: StepState;
};

/** Everything the progress bar needs to render. */
export type ScanProgress = {
  /** 0-100, how far the bar is filled. */
  readonly percent: number;
  /** Text for the current step, also read out by screen readers. */
  readonly label: string;
  readonly steps: readonly ProgressStep[];
};

/** Human text for each phase. Record = TS forces an entry for every phase. */
export const PHASE_LABELS: Readonly<Record<ScanPhase, string>> = {
  queued: "Waiting in queue",
  quick: "Quick checks",
  crawl: "Crawling the site",
  dast: "Testing parameters",
  saving: "Saving results",
  done: "Done",
};

/**
 * How full the bar is when each step STARTS, per scan type.
 * The numbers follow how long each step usually takes (crawl + DAST are the slow part
 * of a standard scan). A phase a type never reaches (crawl in a light scan) is left out.
 */
const PHASE_PERCENT: Readonly<Record<ScanType, Readonly<Partial<Record<ScanPhase, number>>>>> = {
  light: { queued: 0, quick: 10, saving: 90, done: 100 },
  standard: { queued: 0, quick: 5, crawl: 25, dast: 50, saving: 95, done: 100 },
};

/**
 * The phase to show. Scans created before phases existed have none,
 * so guess from the status instead.
 */
function effectivePhase(phase: ScanPhase | undefined, status: ScanStatus): ScanPhase {
  if (phase !== undefined) return phase;
  if (status === "pending") return "queued";
  if (status === "in_progress") return "quick";
  return "done";
}

/**
 * Works out the progress bar for a scan.
 *
 * @param type - The scan type (decides which steps exist).
 * @param phase - The phase the server stored, if any.
 * @param status - The scan status, used when `phase` is missing.
 * @returns Fill percent, current label and the list of steps with their state.
 *
 * @example
 * getScanProgress("standard", "crawl", "in_progress");
 * // { percent: 25, label: "Crawling the site", steps: [queued done, quick done, crawl current, dast todo, saving todo] }
 */
export function getScanProgress(
  type: ScanType,
  phase: ScanPhase | undefined,
  status: ScanStatus,
): ScanProgress {
  const percents = PHASE_PERCENT[type];
  const current: ScanPhase = effectivePhase(phase, status);
  const currentPercent: number = percents[current] ?? 0;

  // The steps this type runs, in order ("done" is the end, not a step to list).
  // SCAN_PHASES keeps the order; no `as` cast needed (Object.keys would give string[]).
  const phases: readonly ScanPhase[] = SCAN_PHASES.filter(
    (p: ScanPhase): boolean => p !== "done" && percents[p] !== undefined,
  );

  const steps: readonly ProgressStep[] = phases.map((p: ScanPhase): ProgressStep => {
    const start: number = percents[p] ?? 0;
    const state: StepState = p === current ? "current" : start < currentPercent ? "done" : "todo";
    return { phase: p, label: PHASE_LABELS[p], state };
  });

  return { percent: currentPercent, label: PHASE_LABELS[current], steps };
}
