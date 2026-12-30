import { spawn } from "node:child_process";
import { env } from "../config/env.js";

/** Options for a single katana crawl. */
export interface KatanaOptions {
  /** Crawl with headless Chromium (needs chromium in the image). */
  readonly headless: boolean;
}

/** Fixed crawl flags: depth, JS parsing, scope, output format and politeness limits. */
const BASE_ARGS = [
  "-d", "3",
  "-jc",
  "-kf", "all",
  "-fs", "fqdn",
  "-f", "qurl",
  "-ct", "2m",
  "-timeout", "10",
  "-rl", "30",
  "-c", "5",
  "-p", "5",
  "-silent",
  "-nc",
  "-ef", "css,png,jpg,jpeg,gif,svg,ico,woff,woff2,ttf",
] as const;

/** Extra flags for headless mode (Deep scan, later). */
const HEADLESS_ARGS = ["-hl", "-nos", "-xhr"] as const;

/** Hard kill after this, even if katana ignores -ct. */
const HARD_TIMEOUT_MS = 150_000;
/** Stop reading (and kill katana) after ~1 MB of output. */
const MAX_OUTPUT_CHARS = 1_000_000;
/** Keep only the end of stderr, for logs. */
const STDERR_TAIL_CHARS = 2_048;

/**
 * Crawls a target with katana and returns the raw URLs it printed
 * (only URLs with query parameters, because of `-f qurl`).
 * Filtering (same host, dedupe, cap) is done by the caller.
 *
 * @param targetUrl - An already validated (SSRF + allowlist) absolute URL.
 * @param options - Crawl options.
 * @param signal - Whole-scan timeout; aborting SIGKILLs katana and rejects.
 * @returns The non-empty output lines of katana.
 * @example
 * const raw = await runKatana("https://demo.owasp-juice.shop", { headless: false },
 *   AbortSignal.timeout(150_000));
 */
export function runKatana(
  targetUrl: string,
  options: KatanaOptions,
  signal: AbortSignal,
): Promise<readonly string[]> {
  const args: readonly string[] = [
    "-u", targetUrl,
    ...BASE_ARGS,
    ...(options.headless ? 
      [...HEADLESS_ARGS, "-scp", 
      env.CHROMIUM_PATH] : []),
  ];

  return new Promise<readonly string[]>((resolve, reject) => {
    const proc = spawn(env.KATANA_PATH, args, {
      stdio: ["ignore", "pipe", "pipe"],
      signal,
      killSignal: "SIGKILL",
    });

    let stdout = "";
    let stderrTail = "";
    let settled = false;

    const timer: NodeJS.Timeout = setTimeout((): void => {
      proc.kill("SIGKILL");
    }, HARD_TIMEOUT_MS);

    /** Runs the callback only once, whatever fires first ("error" or "close"). */
    const finish = (settle: () => void): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      settle();
    };

    proc.stdout.setEncoding("utf8");
    proc.stderr.setEncoding("utf8");

    proc.stdout.on("data", (chunk: string): void => {
      if (stdout.length >= MAX_OUTPUT_CHARS) return;
      stdout += chunk;
      if (stdout.length >= MAX_OUTPUT_CHARS) proc.kill("SIGKILL");
    });

    proc.stderr.on("data", (chunk: string): void => {
      stderrTail = (stderrTail + chunk).slice(-STDERR_TAIL_CHARS);
    });

    // e.g. ENOENT when KATANA_PATH is wrong
    proc.on("error", (err: Error): void => {
      finish((): void => {
        // AbortError = whole-scan timeout, not a start failure: pass it on unchanged.
        reject(err.name === "AbortError" ? err : new Error(`katana failed to start: ${err.message}`));
      });
    });

    proc.on("close", (code: number | null, signal: NodeJS.Signals | null): void => {
      // Split only at the end: a chunk can cut a line in half.
      const urls: readonly string[] = stdout
        .split("\n")
        .map((line: string): string => line.trim())
        .filter((line: string): boolean => line.length > 0);

      if (code !== 0 && urls.length === 0) {
        if (stderrTail.length > 0) console.error("[katana] stderr:", stderrTail);
        finish((): void => {
          reject(new Error(`katana exited with ${code ?? signal ?? "unknown"}`));
        });
        return;
      }

      finish((): void => {
        resolve(urls);
      });
    });
  });
}
