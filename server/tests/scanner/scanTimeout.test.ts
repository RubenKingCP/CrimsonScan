import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { runScanPipeline as RunScanPipeline } from "../../src/scanner/pipeline.js";

/**
 * Fake nuclei/katana: a shell script that saves its PID, then either exits
 * at once or hangs, chosen by an env var. `exec sleep` keeps the same PID,
 * so we can check afterwards that the process really was killed.
 */
const fakeTool = (hangVar: string): string => `#!/bin/sh
echo $$ >> "$FAKE_PID_FILE"
if [ "$${hangVar}" = "1" ]; then exec sleep 30; fi
exit 0
`;

let dir = "";
let pidFile = "";
let runScanPipeline: typeof RunScanPipeline;

/** True if a process with this PID still exists. */
function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0); // signal 0 = only check, send nothing
    return true;
  } catch {
    return false;
  }
}

/** PIDs the fake tools wrote, in start order. */
async function readPids(): Promise<readonly number[]> {
  const text: string = await readFile(pidFile, "utf8").catch((): string => "");
  return text.split("\n").filter((l: string): boolean => l !== "").map(Number);
}

beforeAll(async (): Promise<void> => {
  dir = await mkdtemp(join(tmpdir(), "crimsonscan-timeout-test-"));
  pidFile = join(dir, "pids.txt");
  const nuclei: string = join(dir, "nuclei");
  const katana: string = join(dir, "katana");
  await writeFile(nuclei, fakeTool("FAKE_NUCLEI_HANG"));
  await writeFile(katana, fakeTool("FAKE_KATANA_HANG"));
  await chmod(nuclei, 0o755);
  await chmod(katana, 0o755);

  // env.ts reads these at import time, so stub first, then import fresh.
  vi.stubEnv("NUCLEI_PATH", nuclei);
  vi.stubEnv("KATANA_PATH", katana);
  vi.stubEnv("FAKE_PID_FILE", pidFile);
  vi.resetModules();
  ({ runScanPipeline } = await import("../../src/scanner/pipeline.js"));
});

beforeEach(async (): Promise<void> => {
  await rm(pidFile, { force: true });
  vi.stubEnv("FAKE_NUCLEI_HANG", "0");
  vi.stubEnv("FAKE_KATANA_HANG", "0");
});

afterAll(async (): Promise<void> => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

describe("whole-scan timeout", () => {
  it("rejects a hanging light scan and kills nuclei", async (): Promise<void> => {
    vi.stubEnv("FAKE_NUCLEI_HANG", "1");
    const started: number = Date.now();

    await expect(
      runScanPipeline("https://example.com", "light", AbortSignal.timeout(300)),
    ).rejects.toThrow();

    expect(Date.now() - started).toBeLessThan(5_000); // not the 30 s sleep
    const pids: readonly number[] = await readPids();
    expect(pids).toHaveLength(1);
    expect(pids.every((pid: number): boolean => !isAlive(pid))).toBe(true);
  });

  it("fails a standard scan stuck in katana instead of keeping light results", async (): Promise<void> => {
    vi.stubEnv("FAKE_KATANA_HANG", "1");

    await expect(
      runScanPipeline("https://example.com", "standard", AbortSignal.timeout(500)),
    ).rejects.toThrow();

    const pids: readonly number[] = await readPids();
    expect(pids).toHaveLength(2); // nuclei (finished) + katana (killed)
    expect(pids.every((pid: number): boolean => !isAlive(pid))).toBe(true);
  });

  it("rejects at once when time is already up", async (): Promise<void> => {
    await expect(
      runScanPipeline("https://example.com", "light", AbortSignal.abort()),
    ).rejects.toThrow();
  });

  it("still completes a fast scan within the limit", async (): Promise<void> => {
    await expect(
      runScanPipeline("https://example.com", "standard", AbortSignal.timeout(5_000)),
    ).resolves.toEqual([]);
  });
});

describe("scanErrorMessage", () => {
  it("names the timeout when the signal is aborted", async (): Promise<void> => {
    const { scanErrorMessage } = await import("../../src/scanner/runner.js");
    const err: Error = new Error("The operation was aborted");
    expect(scanErrorMessage(err, AbortSignal.abort(), 15 * 60_000)).toBe("Scan timed out after 15 min");
    expect(scanErrorMessage(err, new AbortController().signal, 15 * 60_000)).toBe("The operation was aborted");
    expect(scanErrorMessage("boom", new AbortController().signal, 60_000)).toBe("boom");
  });
});
