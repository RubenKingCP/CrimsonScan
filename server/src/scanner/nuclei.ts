import { spawn } from "node:child_process";
import readline from "node:readline";
import { env } from "../config/env.js";
import type { ParsedFinding, Severity } from "../types/findings.js";

/** Severities we store as-is. */
const SEVERITIES: Severity[] = ["critical", "high", "medium", "low"];

/**
 * "info" templates we still want to show users, stored as "low".
 * Most info results (tech detection etc.) are noise, so this is an allowlist.
 */
const INFO_ALLOWLIST = new Set(["http-missing-security-headers"]);

/** Hard limit for one scan. A stuck process is killed after this. */
const TIMEOUT_MS = 10 * 60_000; // 10 minutes (~2x a normal light scan)

/**
 * Runs a light Nuclei scan against a single target and returns its findings.
 *
 * - Light scan = config and exposure checks (OWASP A01/A02/A05), not a crawl.
 *   Deep injection testing is the heavy scan's job (ZAP).
 * - Spawned with an argument array (no shell), so the user-supplied URL
 *   can't be used for command injection.
 * - Output is JSONL: one JSON object per line, one finding each.
 *
 * @param target - A URL that has already passed validation and the SSRF check.
 * @returns The parsed findings, in CrimsonScan's own format.
 * @throws If Nuclei can't start, exits with an error, or times out.
 */
export function runNuclei(target: string): Promise<ParsedFinding[]> {
  return new Promise((resolve, reject) => {
    const proc = spawn(env.NUCLEI_PATH, [
      "-u", target,
      "-severity", "critical,high,medium,low,info", // info is filtered by INFO_ALLOWLIST below
      "-tags", "misconfig,exposure,xss,sqli,lfi,redirect,ssl",
      "-etags", "cve,wordpress,wp-plugin,tech",   // skip product-specific CVEs and tech detection
      "-timeout", "5",       // per-request timeout, in seconds
      "-retries", "1",       // retry a failed request once
      "-rate-limit", "30",   // max requests per second, gentle on small sites
      "-c", "5",             // templates run in parallel
      "-jsonl",              // one JSON finding per line
      "-omit-raw",           // skip raw HTTP request/response (large, unused)
      "-silent",             // only print findings, no banner/progress
      "-ni",                 // no interactsh: don't call external OAST servers
    ]);

    const findings: ParsedFinding[] = [];
    const rl = readline.createInterface({ input: proc.stdout });

    // Drain stderr: a full buffer can freeze Nuclei. Keep the last message for errors.
    let lastErr = "";
    proc.stderr.on("data", (d) => { lastErr = d.toString().trim(); });

    const timer = setTimeout(() => {
      proc.kill("SIGKILL"); // force-kill: can't be ignored
      reject(new Error("Nuclei timed out"));
    }, TIMEOUT_MS);

    rl.on("line", (line) => {
      let raw: any;
      try {
        raw = JSON.parse(line);
      } catch {
        return; // skip non-JSON lines
      }

      const templateId: string = raw["template-id"];
      let severity = raw.info?.severity;

      // Keep only allowlisted info findings, and show them as "low".
      if (severity === "info") {
        if (!INFO_ALLOWLIST.has(templateId)) return;
        severity = "low";
      }
      if (!SEVERITIES.includes(severity)) return;

      const cwe = raw.info.classification?.["cwe-id"]?.[0];
      const rem = raw.info.remediation;

      findings.push({
        scanner: "nuclei",
        ruleId: templateId,
        title: raw.info.name,
        severity: severity as Severity, // safe: checked against SEVERITIES above
        description: raw.info.description ?? raw.info.name,
        url: raw["matched-at"],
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