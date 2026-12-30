import { Scan, type ScanDocument } from "../model/Scan.js";
import { Finding } from "../model/Finding.js";
import { runScanPipeline } from "./pipeline.js";
import { env } from "../config/env.js";



// Types
type MarkedStatus = "open" | "closed" | "ignored";

/** "Same problem at the same place" across two scans. */
function findingKey(f: { readonly ruleId: string; readonly url: string }): string {
  return `${f.ruleId}::${f.url}`;
}
/**
 * Atomically claims the oldest pending scan and marks it in_progress.
 * Atomic = find + update in ONE database operation, so two runners
 * can never claim the same scan.
 * @returns The claimed scan, or null if the queue is empty.
 */
export async function claimNextScan(): Promise<ScanDocument | null> {
  return Scan.findOneAndUpdate(
    { status: "pending" },
    { $set: { status: "in_progress", startedAt: new Date() } },
    { sort: { createdAt: 1 }, returnDocument: "after" }
  ).exec();
}

/**
 * After a successful scan: copy closed/ignored marks from older scans of the
 * same user + target + type onto the new findings, then delete the older scans.
 * Order matters: copy BEFORE deleting, and delete findings BEFORE scans.
 */
async function replaceOlderScans(scan: ScanDocument): Promise<void> {
  const older = await Scan.find(
    {
      userId: scan.userId,
      target: scan.target,
      type: scan.type,
      status: { $in: ["failed", "completed"] },
      _id: { $ne: scan._id },
    },
    { _id: 1 }
  ).lean();
  if (older.length === 0) return;

  const olderIds = older.map((s) => s._id);

  // 1) Old marks, oldest first, so a newer mark overwrites an older one in the Map.
  const oldMarked = await Finding.find(
    { scanId: { $in: olderIds }, status: { $in: ["closed", "ignored"] } },
    { ruleId: 1, url: 1, status: 1 }
  )
    .sort({ createdAt: 1 })
    .lean<{ ruleId: string; url: string; status: MarkedStatus }[]>();

  const marks: ReadonlyMap<string, MarkedStatus> = new Map(
    oldMarked.map((f): [string, MarkedStatus] => [findingKey(f), f.status])
  );
  // 2) The new scan's findings that match a mark get that status.
  const fresh = await Finding.find({ scanId: scan._id }, { _id: 1, ruleId: 1, url: 1 }).lean();

  const ops = fresh.flatMap((f) => {
    const mark: MarkedStatus | undefined = marks.get(findingKey(f));
    return mark === undefined
      ? []
      : [{ updateOne: { filter: { _id: f._id }, update: { $set: { status: mark } } } }];
  });
  if (ops.length > 0) {
    await Finding.bulkWrite(ops);
  }
  // 3) Delete old findings first, then the old scans.
  await Finding.deleteMany({ scanId: { $in: olderIds } });
  await Scan.deleteMany({ _id: { $in: olderIds } });
}

/**
 * Turns a caught scan error into the text stored on the failed scan.
 * A timeout gets its own clear message instead of Node's "The operation was aborted".
 *
 * @param error - Whatever the pipeline threw.
 * @param signal - The scan's timeout signal.
 * @param timeoutMs - The limit that was used, for the message.
 * @returns The error message to save.
 * @example
 * scanErrorMessage(err, AbortSignal.timeout(1), 900_000); // "Scan timed out after 15 min"
 */
export function scanErrorMessage(error: unknown, signal: AbortSignal, timeoutMs: number): string {
  if (signal.aborted) return `Scan timed out after ${Math.round(timeoutMs / 60_000)} min`;
  return error instanceof Error ? error.message : String(error);
}

/**
 * Runs one claimed scan to completion and stores the result.
 * Never throws: any failure is recorded on the scan as status "failed",
 * because the caller is a timer with nobody waiting for errors.
 * The whole pipeline shares one deadline (SCAN_TIMEOUT_MS): when it passes,
 * the running tool is SIGKILLed and the scan ends as failed, so `busy` is freed.
 */
export async function processScan(scan: ScanDocument): Promise<void> {
  // One signal for the whole scan; its timer starts now, not when each tool starts.
  const signal: AbortSignal = AbortSignal.timeout(env.SCAN_TIMEOUT_MS);
  try {
    const findings = await runScanPipeline(scan.target, scan.type, signal);

    // Save all findings in one round-trip, linked to this scan.
    if (findings.length > 0) {
      await Finding.insertMany(findings.map((f) => ({ ...f, scanId: scan._id })));
    }

    // Summary counts shown on the dashboard and the scans table.
    scan.counts = findings.reduce(
      (acc, f) => {
        acc[f.severity]++;
        return acc;
      },
      { critical: 0, high: 0, medium: 0, low: 0 }
    );
    scan.status = "completed";
    scan.finishedAt = new Date();
    await scan.save();
  } catch (error) {
    const message: string = scanErrorMessage(error, signal, env.SCAN_TIMEOUT_MS);
    console.error(`Scan ${scan._id} failed:`, message);

    // Saving the failure can fail too (e.g. DB down). Log it, never throw.
    try {
      scan.status = "failed";
      scan.error = message;
      scan.finishedAt = new Date();
      await scan.save();
    } catch (saveError) {
      console.error(`Could not mark scan ${scan._id} as failed:`, saveError);
    }
  }

  // Cleanup: copy closed/ignored marks from older scans, then delete the old scans.
  if (scan.status !== "completed") return;

  try {
    await replaceOlderScans(scan);
  } catch (err) {
    console.error(`[runner] cleanup for scan ${scan._id} failed:`, err); // never fail a good scan
  }
}

/** True while a scan is running. Limits the runner to one scan at a time. */
let busy = false;

/**
 * Starts the background loop that picks up pending scans.
 * @param intervalMs - How often to check the queue.
 */
export function startRunner(intervalMs = 5000): void {
  setInterval(async () => {
    if (busy) return; // previous scan still running
    busy = true;
    try {
      const scan = await claimNextScan();
      if (scan) await processScan(scan);
    } catch (error) {
      console.error("Runner error:", error);
    } finally {
      busy = false; // always release, even if something threw
    }
  }, intervalMs);
}

/**
 * Called once on server start. A scan still marked in_progress
 * was killed by the restart, so it can never finish. Mark it failed.
 */
export async function recoverStaleScans(): Promise<void> {
  const res = await Scan.updateMany(
    { status: "in_progress" },
    { $set: { status: "failed", error: "Server restarted during scan", finishedAt: new Date() } }
  );
  if (res.modifiedCount > 0) {
    console.warn(`Marked ${res.modifiedCount} interrupted scan(s) as failed`);
  }
}