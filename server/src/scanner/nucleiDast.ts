import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import readline from "node:readline";
import { env } from "../config/env.js";
import type { ParsedFinding } from "../types/findings.js";
import { buildTitle, isNucleiResult, isSeverity } from "./nuclei.js";

/** Hard limit for the DAST run. 50 URLs x fuzz templates finish well before this. */
const DAST_TIMEOUT_MS = 6 * 60_000;

/** Fixed flags for the DAST run (the list file is added per scan). */
const DAST_ARGS = [
  "-dast",               // only fuzzing templates, on the URLs' query params
  "-severity", "critical,high,medium,low",
  "-timeout", "5",
  "-retries", "1",
  "-rate-limit", "30",
  "-c", "5",
  "-jsonl",
  "-omit-raw",
  "-silent",
  "-duc",
  // Interactsh stays ON here: blind SSRF/injection checks need it.
  // Add "-ni" if you want no calls to oast.me.
] as const;

/**
 * Spawns nuclei on a URL list file and collects its findings.
 *
 * @param listFile - Path of a file with one URL per line.
 * @param fallbackUrl - Used as finding URL when nuclei gives no matched-at.
 * @param signal - Aborts the run: nuclei is SIGKILLed and the promise rejects (no partial results).
 * @returns The parsed findings.
 */
function spawnDast(
  listFile: string,
  fallbackUrl: string,
  signal: AbortSignal,
): Promise<ParsedFinding[]> {
  return new Promise<ParsedFinding[]>((resolve, reject) => {
    const proc = spawn(env.NUCLEI_PATH, ["-list", listFile, ...DAST_ARGS], {
      stdio: ["ignore", "pipe", "pipe"],
      // "error" (AbortError) fires before "close", so an abort rejects even with partial findings.
      signal,
      killSignal: "SIGKILL",
    });

    const findings: ParsedFinding[] = [];
    const rl = readline.createInterface({ input: proc.stdout });

    let lastErr = "";
    let settled = false;

    const timer: NodeJS.Timeout = setTimeout((): void => {
      proc.kill("SIGKILL");
    }, DAST_TIMEOUT_MS);

    /** Settles the promise only once ("error" and "close" can both fire). */
    const finish = (settle: () => void): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      settle();
    };

    proc.stderr.on("data", (d: Buffer): void => {
      lastErr = d.toString().trim();
    });

    rl.on("line", (line: string): void => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(line);
      } catch {
        return;
      }
      if (!isNucleiResult(parsed)) return;

      const severity = parsed.info.severity;
      if (!isSeverity(severity)) return; // also drops "info"

      const cwe = parsed.info.classification?.["cwe-id"]?.[0];
      const rem = parsed.info.remediation;

      findings.push({
        scanner: "nuclei",
        ruleId: parsed["template-id"],
        title: buildTitle(parsed),
        severity,
        description: parsed.info.description ?? parsed.info.name,
        url: parsed["matched-at"] ?? fallbackUrl,
        ...(cwe && { cweId: cwe }),
        ...(rem && { recommendation: rem }),
      });
    });

    proc.on("error", (err: Error): void => {
      finish((): void => {
        reject(err); // e.g. ENOENT: wrong NUCLEI_PATH
      });
    });

    proc.on("close", (code: number | null, signal: NodeJS.Signals | null): void => {
      if (code === 0) {
        finish((): void => {
          resolve(findings);
        });
        return;
      }
      // Killed by the timer but found something: keep the partial results.
      if (signal === "SIGKILL" && findings.length > 0) {
        finish((): void => {
          resolve(findings);
        });
        return;
      }
      finish((): void => {
        reject(new Error(`Nuclei DAST exited with ${code ?? signal ?? "unknown"}: ${lastErr}`));
      });
    });
  });
}

/**
 * Runs `nuclei -dast` on the URLs found by the crawl.
 * The URLs go through a temp file (`-list`), which is always deleted afterwards.
 *
 * @param urls - Filtered crawl output (same host as the validated target, max 50).
 * @param target - The validated scan target, used as fallback finding URL.
 * @param signal - Whole-scan timeout; aborting kills nuclei.
 * @returns The DAST findings; empty if there were no URLs to fuzz.
 * @throws If nuclei can't start, fails without results, or is aborted.
 * @example
 * const dast = await runNucleiDast(["https://demo.owasp-juice.shop/rest/products/search?q=a"],
 *   "https://demo.owasp-juice.shop", AbortSignal.timeout(300_000));
 */
export async function runNucleiDast(
  urls: readonly string[],
  target: string,
  signal: AbortSignal,
): Promise<ParsedFinding[]> {
  if (urls.length === 0) return [];

  const dir = await mkdtemp(join(tmpdir(), "crimsonscan-dast-"));
  try {
    const listFile = join(dir, "urls.txt");
    await writeFile(listFile, `${urls.join("\n")}\n`, { mode: 0o600 });
    return await spawnDast(listFile, target, signal);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
