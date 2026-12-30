import { spawn } from "node:child_process";
import readline from "node:readline";
import { env } from "../config/env.js";
import type { ParsedFinding, Severity } from "../types/findings.js";
import type { NucleiResult } from "../types/findings.js";

/** Severities we store as-is. */
const SEVERITIES: readonly Severity[] = ["critical", "high", "medium", "low"];

/** OWASP Top 10:2025 categories the light scan can check from the outside. */
export type OwaspCategory = "A01" | "A02" | "A04" | "A05" | "A10";

/**
 * The only templates the light scan runs, each mapped to its OWASP category.
 * Ids checked against projectdiscovery/nuclei-templates on 2 Dec 2026 (all unique).
 * Every template here was hand-picked as "something the user can fix",
 * so an "info" match from this list is kept and stored as "low".
 *
 * Later: use the category to link a finding to its /learn page.
 */
export const OWASP_TEMPLATES = {
  // A01 Broken Access Control
  "generic-linux-lfi": "A01",
  "generic-windows-lfi": "A01",
  "open-redirect-generic": "A01",
  "cors-misconfig": "A01",
  "directory-listing": "A01",
  "directory-listing-no-host-header": "A01",
  "backup-directory-listing": "A01",

  // A02 Security Misconfiguration: headers & cookies
  "http-missing-security-headers": "A02",
  "cookies-without-httponly": "A02",
  "cookies-without-secure": "A02",
  "missing-cookie-samesite-strict": "A02",
  "weak-csp-detect": "A02",
  "csp-script-src-wildcard": "A02",
  "weak-hsts-detect": "A02",
  // A02: server
  "http-trace": "A02",
  "server-status": "A02",
  "node-express-status": "A02",
  "node-express-dev-env": "A02",
  // A02: exposed files
  "generic-env": "A02",
  "laravel-env": "A02",
  "nextjs-vite-public-env": "A02",
  "git-config": "A02",
  "exposed-gitignore": "A02",
  "git-logs-exposure": "A02",
  "ds-store-file": "A02",
  "package-json": "A02",
  "docker-compose-config": "A02",
  "dockerfile-hidden-disclosure": "A02",
  "node-repl-history-disclosure": "A02",
  "phpinfo-files": "A02",
  "private-key-exposure": "A02",
  "mysql-history": "A02",
  "swagger-api": "A02",

  // A04 Cryptographic Failures
  "deprecated-tls": "A04",
  "expired-ssl": "A04",
  "self-signed-ssl": "A04",
  "mismatched-ssl-certificate": "A04",
  "revoked-ssl-certificate": "A04",
  "untrusted-root-certificate": "A04",
  "weak-cipher-suites": "A04",

  // A05 Injection (base URL + common params only, no crawl)
  "error-based-sql-injection": "A05",
  "xss-uri-reflected": "A05",
  "top-xss-params": "A05",
  "crlf-injection-generic": "A05",
  "host-header-injection": "A05",

  // A10 Mishandling of Exceptional Conditions
  "express-stack-trace": "A10",
  "dont-panic-traceback": "A10",
  "error-logs": "A10",
} as const satisfies Record<string, OwaspCategory>;

/** Type guard: is this template id one of ours? */
function isOwaspTemplate(id: string): id is keyof typeof OWASP_TEMPLATES {
  return Object.hasOwn(OWASP_TEMPLATES, id);
}

/** Type guard: narrows a plain string to Severity. */
export function isSeverity(value: string): value is Severity {
  return (SEVERITIES as readonly string[]).includes(value);
}

/**
 * Runtime check for one Nuclei JSONL line.
 * Checks only the fields we can't work without; optional ones are read with ?.
 */
export function isNucleiResult(value: unknown): value is NucleiResult {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  const info = v["info"];
  if (typeof info !== "object" || info === null) return false;
  const i = info as Record<string, unknown>;
  return (
    typeof v["template-id"] === "string" &&
    typeof i["name"] === "string" &&
    typeof i["severity"] === "string"
  );
}

/** Computed once, passed to Nuclei's -id flag. */
const TEMPLATE_IDS: string = Object.keys(OWASP_TEMPLATES).join(",");

/**
 * Builds a readable title. Templates with several matchers report each
 * match separately, so without the matcher name they'd all look identical.
 * e.g. "HTTP Missing Security Headers: content-security-policy"
 */
export function buildTitle(raw: NucleiResult): string {
  const matcher = raw["matcher-name"];
  return matcher ? `${raw.info.name}: ${matcher}` : raw.info.name;
}

/** Hard limit for one scan. A stuck process is killed after this. */
const TIMEOUT_MS = 10 * 60_000; // 10 minutes, generous for the curated list

/**
 * Runs a light Nuclei scan against a single target and returns its findings.
 *
 * - Light scan = a curated list of OWASP Top 10 checks (see OWASP_TEMPLATES), not a crawl.
 *   Deep injection testing is the heavy scan's job (ZAP).
 * - Spawned with an argument array (no shell), so the user-supplied URL
 *   can't be used for command injection.
 * - Output is JSONL: one JSON object per line, one finding each.
 *
 * @param target - A URL that has already passed validation and the SSRF check.
 * @param signal - Aborts the run (whole-scan timeout): nuclei is SIGKILLed and the promise rejects.
 * @returns The parsed findings, in CrimsonScan's own format.
 * @throws If Nuclei can't start, exits with an error, times out or is aborted.
 * @example
 * const findings = await runNuclei("https://demo.owasp-juice.shop", AbortSignal.timeout(60_000));
 */
export function runNuclei(target: string, signal: AbortSignal): Promise<ParsedFinding[]> {
  return new Promise((resolve, reject) => {
    const proc = spawn(env.NUCLEI_PATH, [
      "-u", target,
      "-id", TEMPLATE_IDS,   // run only our curated templates
      "-severity", "critical,high,medium,low,info", // info is mapped to "low" below
      "-itags", "fuzz",      // directory-listing is tagged "fuzz", which Nuclei skips by default
      "-timeout", "5",       // per-request timeout, in seconds
      "-retries", "1",       // retry a failed request once
      "-rate-limit", "30",   // max requests per second, gentle on small sites
      "-c", "5",             // templates run in parallel
      "-jsonl",              // one JSON finding per line
      "-omit-raw",           // skip raw HTTP request/response (large, unused)
      "-silent",             // only print findings, no banner/progress
      "-ni",                 // no interactsh: don't call external OAST servers
      "-duc",                // skip the update check (update the image instead)
    ], {
      // stdin "ignore": nuclei must not wait for targets on stdin
      // (a never-closed pipe made the light scan hang ~4 min).
      // stdout/stderr stay "pipe": we read findings and errors from them.
      stdio: ["ignore", "pipe", "pipe"],
      // On abort Node kills the child and emits "error" (AbortError), handled below.
      signal,
      killSignal: "SIGKILL",
    });

    const findings: ParsedFinding[] = [];
    const rl = readline.createInterface({ input: proc.stdout });

    // Drain stderr: a full buffer can freeze Nuclei. Keep the last message for errors.
    let lastErr = "";
    proc.stderr.on("data", (d: Buffer) => { lastErr = d.toString().trim(); });

    const timer = setTimeout(() => {
      proc.kill("SIGKILL"); // force-kill: can't be ignored
      reject(new Error("Nuclei timed out"));
    }, TIMEOUT_MS);

    rl.on("line", (line: string) => {
      // JSON.parse gives unknown data; the guard checks its shape.
      let parsed: unknown;
      try {
        parsed = JSON.parse(line);
      } catch {
        return; // skip non-JSON lines
      }
      if (!isNucleiResult(parsed)) return; // wrong shape: skip
      const raw = parsed; // now typed as NucleiResult

      const templateId = raw["template-id"];

      // Defense in depth: ignore anything outside our list.
      if (!isOwaspTemplate(templateId)) return;

      // Every curated template is actionable, so info becomes "low".
      const severity = raw.info.severity === "info" ? "low" : raw.info.severity;
      if (!isSeverity(severity)) return; // narrows string to Severity

      const cwe = raw.info.classification?.["cwe-id"]?.[0];
      const rem = raw.info.remediation;

      findings.push({
        scanner: "nuclei",
        ruleId: templateId,
        title: buildTitle(raw),
        severity, // already narrowed by isSeverity
        description: raw.info.description ?? raw.info.name,
        url: raw["matched-at"] ?? target, // matched-at is optional
        // Optional fields are only added when present (exactOptionalPropertyTypes).
        ...(cwe && { cweId: cwe }),
        ...(rem && { recommendation: rem }),
      });
    });

    proc.on("error", (err) => {
      clearTimeout(timer);
      reject(err); // e.g. ENOENT: Nuclei isn't installed or NUCLEI_PATH is wrong
    });

    proc.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(findings);
      else reject(new Error(`Nuclei exited with code ${code}: ${lastErr}`));
    });
  });
}
