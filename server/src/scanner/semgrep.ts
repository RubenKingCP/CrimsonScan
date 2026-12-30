import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import * as z from "zod";
import { env } from "../config/env.js";

/** Hard kill after this, even if Semgrep's own --timeout per file never fires. */
const HARD_TIMEOUT_MS = 5 * 60_000;
/** Semgrep prints ONE JSON document. Stop reading (and kill it) past ~20 MB. */
const MAX_OUTPUT_CHARS = 20_000_000;
/** Keep only the end of stderr, for the error message. */
const STDERR_TAIL_CHARS = 500;

/** Folders and files that are never the user's own code. */
const EXCLUDES = ["node_modules", "dist", "build", "vendor", ".git", "*.min.js", "*.bundle.js"] as const;

/** One Semgrep result, only the fields we use. Zod drops everything else. */
const semgrepResultSchema = z.object({
  check_id: z.string().min(1),
  path: z.string().min(1),
  start: z.object({ line: z.number().int().positive() }),
  end: z.object({ line: z.number().int().positive() }),
  extra: z.object({
    message: z.string(),
    severity: z.string(),
    metadata: z
      .object({
        // "security", "correctness", "best-practice", ... We keep only "security".
        category: z.string().optional(),
        // Most rules give a list ("CWE-95: ..."), a few a single string.
        cwe: z.union([z.string(), z.array(z.string())]).optional(),
      })
      .optional(),
  }),
});

/** A parsed Semgrep result. */
export type SemgrepResult = z.infer<typeof semgrepResultSchema>;

/** The top level of `semgrep --json`: results are checked one by one below. */
const semgrepOutputSchema = z.object({
  results: z.array(z.unknown()),
});

/**
 * Parses the stdout of `semgrep --json`.
 * Each result is checked on its own, so one odd result is skipped instead of
 * losing the whole scan.
 *
 * @param stdout - The JSON text Semgrep printed.
 * @returns The results that have every field we need.
 * @throws {Error} If the text is not JSON or has no `results` array.
 * @example
 * parseSemgrepOutput('{"results":[],"errors":[]}'); // []
 */
export function parseSemgrepOutput(stdout: string): SemgrepResult[] {
  let json: unknown;
  try {
    json = JSON.parse(stdout);
  } catch {
    throw new Error("Semgrep did not print valid JSON");
  }

  const top = semgrepOutputSchema.safeParse(json);
  if (!top.success) throw new Error("Semgrep output has no results array");

  return top.data.results.flatMap((r: unknown): SemgrepResult[] => {
    const one = semgrepResultSchema.safeParse(r);
    return one.success ? [one.data] : [];
  });
}

/**
 * The command line for one scan. Exported for the tests.
 * - --metrics=off / --disable-version-check: no calls home, no network at all.
 * - --config <dir>: our pinned opengrep-rules on disk, never the Registry (p/...),
 *   whose license forbids offering it to others as a service.
 * - --timeout / --max-target-bytes: skip one huge or slow file instead of hanging.
 * - "." at the end, run with cwd = the repo, so paths come out relative.
 *
 * @param rulesDirs - Rule folders, e.g. ["/opt/rules/javascript", "/opt/rules/typescript"].
 * @returns The argument array for spawn (no shell).
 * @example
 * buildSemgrepArgs(["/opt/rules/javascript"]); // ["scan", "--json", ..., "--config", "/opt/rules/javascript", ..., "."]
 */
export function buildSemgrepArgs(rulesDirs: readonly string[]): string[] {
  return [
    "scan",
    "--json",
    "--quiet",
    "--metrics=off",
    "--disable-version-check",
    "--timeout", "20",
    "--max-target-bytes", "1000000",
    "--jobs", "2",
    ...rulesDirs.flatMap((dir: string): string[] => ["--config", dir]),
    ...EXCLUDES.flatMap((ex: string): string[] => ["--exclude", ex]),
    ".",
  ];
}

/**
 * Runs Semgrep on a downloaded repo. It only READS the code: nothing from the
 * repo is ever executed (no npm install, no build).
 *
 * The child gets a minimal environment, so Semgrep (and anything in its
 * process tree) never sees SESSION_SECRET, MONGODB_URI or the API keys.
 * Its HOME is a fresh temp folder, because Semgrep writes ~/.semgrep/settings.yml
 * and a log there, and the container's real home is read-only.
 *
 * @param repoDir - The folder from downloadRepo.
 * @returns The parsed results.
 * @throws {Error} If Semgrep can't start, fails, prints too much or times out.
 * @example
 * const results = await runSemgrep("/tmp/crimsonscan-repo-abc");
 */
export async function runSemgrep(repoDir: string): Promise<SemgrepResult[]> {
  const home: string = await mkdtemp(path.join(tmpdir(), "crimsonscan-semgrep-"));
  try {
    return await spawnSemgrep(repoDir, home);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}

/** The process part of {@link runSemgrep}: spawn, read stdout, enforce limits. */
function spawnSemgrep(repoDir: string, home: string): Promise<SemgrepResult[]> {
  return new Promise<SemgrepResult[]>((resolve, reject) => {
    const proc = spawn(env.SEMGREP_PATH, buildSemgrepArgs(env.SEMGREP_RULES), {
      cwd: repoDir,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        // The venv's bin first: semgrep starts semgrep-core from there.
        PATH: `${path.dirname(env.SEMGREP_PATH)}:/usr/local/bin:/usr/bin:/bin`,
        HOME: home,
        LANG: "C.UTF-8",
        SEMGREP_SEND_METRICS: "off",
        SEMGREP_ENABLE_VERSION_CHECK: "0",
      },
    });

    let stdout = "";
    let stderrTail = "";
    let settled = false;

    /** Rejects once and kills the process. */
    const fail = (err: Error): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      proc.kill("SIGKILL");
      reject(err);
    };

    const timer = setTimeout(() => fail(new Error("Semgrep timed out")), HARD_TIMEOUT_MS);

    proc.stdout.setEncoding("utf8");
    proc.stdout.on("data", (chunk: string) => {
      stdout += chunk;
      if (stdout.length > MAX_OUTPUT_CHARS) fail(new Error("Semgrep output is too large"));
    });

    // Drain stderr (a full pipe can freeze the child). Keep only the end.
    proc.stderr.setEncoding("utf8");
    proc.stderr.on("data", (chunk: string) => {
      stderrTail = (stderrTail + chunk).slice(-STDERR_TAIL_CHARS);
    });

    proc.on("error", (err: Error) => fail(err)); // e.g. ENOENT: wrong SEMGREP_PATH

    proc.on("close", (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      // 0 = ran fine (with or without findings). 1 = findings with --error (not used, but harmless).
      if (code !== 0 && code !== 1) {
        reject(new Error(`Semgrep exited with code ${String(code)}: ${stderrTail.trim()}`));
        return;
      }
      try {
        resolve(parseSemgrepOutput(stdout));
      } catch (err: unknown) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  });
}
