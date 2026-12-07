// Goes in src/scanner/pipeline.ts, next to nuclei.ts, katana.ts, crawlFilter.ts, nucleiDast.ts.
import type { ParsedFinding } from "../types/findings.js";
import type { ScanType } from "../types/scan.js";
import { filterCrawledUrls } from "./crawlFilter.js";
import { runKatana } from "./katana.js";
import { runNuclei } from "./nuclei.js";
import { runNucleiDast } from "./nucleiDast.js";

/**
 * Removes duplicate findings (same rule on the same URL).
 * Needed because a check like crlf-injection-generic can match
 * in both the light run and the DAST run. The first one wins.
 *
 * @param findings - Findings from all runs, light first.
 * @returns Unique findings, in their original order.
 */
export function dedupeFindings(findings: readonly ParsedFinding[]): ParsedFinding[] {
  const byKey = new Map<string, ParsedFinding>();
  for (const f of findings) {
    const key = `${f.ruleId}|${f.url}`;
    if (!byKey.has(key)) byKey.set(key, f);
  }
  return [...byKey.values()];
}

/**
 * Runs the scanners for the chosen scan type.
 * - light:    curated nuclei checks on the base URL.
 * - standard: light + katana crawl + nuclei -dast on the crawled URLs.
 * A failed crawl/DAST never loses the light results: it is logged and skipped.
 *
 * @param target - A URL that already passed validation, SSRF and allowlist checks.
 * @param type - The scan type stored on the Scan.
 * @returns All findings for this scan.
 * @throws Only if the light nuclei run itself fails.
 */
export async function runScanPipeline(target: string, type: ScanType): Promise<ParsedFinding[]> {
  const light = await runNuclei(target);
  if (type === "light") return light;

  try {
    const raw = await runKatana(target, { headless: false });
    const urls = filterCrawledUrls(target, raw);
    console.info(`[scan] katana: ${raw.length} raw -> ${urls.length} URLs for DAST`);

    const dast = await runNucleiDast(urls, target);
    return dedupeFindings([...light, ...dast]);
  } catch (err: unknown) {
    console.error("[scan] crawl/DAST failed, keeping light results:", err);
    return light;
  }
}
