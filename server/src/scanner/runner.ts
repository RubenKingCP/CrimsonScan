import { Scan, type ScanDocument } from "../model/Scan.js";
import { Finding } from "../model/Finding.js";
import { runNuclei } from "./nuclei.js";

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
 * Runs one claimed scan to completion and stores the result.
 * Never throws: any failure is recorded on the scan as status "failed",
 * because the caller is a timer with nobody waiting for errors.
 */
export async function processScan(scan: ScanDocument): Promise<void> {
  try {
    const findings = await runNuclei(scan.target);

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
    const message = error instanceof Error ? error.message : String(error);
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

  // CHECK if the scan is completed
  if (scan.status !== "completed")  return;

  // Clean up earlier failed attempts for this target, now that one succeeded.
  try {
    const oldFailed = await Scan.find(
      {
        userId: scan.userId,
        target: scan.target,
        status: "failed",
        createdAt: { $lt: scan.createdAt }, // only failures OLDER than this success
      },
      { _id: 1 }
    ).lean();

    if (oldFailed.length > 0) {
      const ids = oldFailed.map((s) => s._id);
      await Finding.deleteMany({ scanId: { $in: ids } });
      await Scan.deleteMany({ _id: { $in: ids } });
    }
  } catch (err) {
    console.error("[runner] failed-scan cleanup error:", err);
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