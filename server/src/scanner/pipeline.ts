// Goes in src/scanner/pipeline.ts, next to nuclei.ts, katana.ts, crawlFilter.ts, nucleiDast.ts.
import type { ParsedFinding } from "../types/findings.js";
import type { ScanType } from "../types/scan.js";
import { filterCrawledUrls } from "./crawlFilter.js";
import { runKatana } from "./katana.js";
import { runNuclei } from "./nuclei.js";
import { runNucleiDast } from "./nucleiDast.js";
import { env } from "../config/env.js";

/**
 * Removes duplicate findings (same rule, same title, same URL).
 * Needed because a check like crlf-injection-generic can match
 * in both the light run and the DAST run. The first one wins.
 * The title is part of the key on purpose: one template can report several
 * matchers on the same URL (http-missing-security-headers gives one finding
 * per missing header, "...: content-security-policy" etc.), and those are
 * different findings that must all be kept.
 *
 * @param findings - Findings from all runs, light first.
 * @returns Unique findings, in their original order.
 */
export function dedupeFindings(findings: readonly ParsedFinding[]): ParsedFinding[] {
  const byKey = new Map<string, ParsedFinding>();
  for (const f of findings) {
    const key = `${f.ruleId}|${f.title}|${f.url}`;
    if (!byKey.has(key)) byKey.set(key, f);
  }
  return [...byKey.values()];
}

/**
 * Runs the scanners for the chosen scan type.
 * - light:    curated nuclei checks on the base URL.
 * - standard: light + katana crawl + nuclei -dast on the crawled URLs.
 * A failed crawl/DAST never loses the light results: it is logged and skipped.
 * A timeout (aborted signal) is different: it always rejects, so the scan fails.
 *
 * @param target - A URL that already passed validation, SSRF and allowlist checks.
 * @param type - The scan type stored on the Scan.
 * @param signal - Whole-scan timeout, passed to every tool so its process is killed.
 * @returns All findings for this scan.
 * @throws If the light nuclei run fails, or if the signal is aborted.
 * @example
 * const findings = await runScanPipeline("https://demo.owasp-juice.shop", "standard",
 *   AbortSignal.timeout(15 * 60_000));
 */
export async function runScanPipeline(
  target: string,
  type: ScanType,
  signal: AbortSignal,
): Promise<ParsedFinding[]> {
  const light = await runNuclei(target, signal);
  if (type === "light") return light;

  try {
    signal.throwIfAborted(); // don't start a crawl when time is already up
    console.info(`[scan] katana start (headless=${String(env.KATANA_HEADLESS)})`);
    const raw = await runKatana(target, { headless: env.KATANA_HEADLESS }, signal);
    const urls = filterCrawledUrls(target, raw);
    console.info(`[scan] katana: ${raw.length} raw -> ${urls.length} URLs for DAST`);

    signal.throwIfAborted();
    const dast = await runNucleiDast(urls, target, signal);
    return dedupeFindings([...light, ...dast]);
  } catch (err: unknown) {
    if (signal.aborted) throw err; // timeout: fail the scan, never "completed" with light only
    console.error("[scan] crawl/DAST failed, keeping light results:", err);
    return light;
  }
}