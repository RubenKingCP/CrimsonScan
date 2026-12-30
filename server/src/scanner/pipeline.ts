// Goes in src/scanner/pipeline.ts, next to nuclei.ts, katana.ts, crawlFilter.ts, nucleiDast.ts.
import type { ParsedFinding } from "../types/findings.js";
import type { ScanType } from "../types/scan.js";
import { filterCrawledUrls } from "./crawlFilter.js";
import { runKatana } from "./katana.js";
import { runNuclei } from "./nuclei.js";
import { runNucleiDast } from "./nucleiDast.js";
import { runCodeScan } from "./codeScan.js";
import type { CodeScanHooks } from "./codeScan.js";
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
 * - code:     Semgrep on a public GitHub repo (no request ever goes to a website).
 * A failed crawl/DAST never loses the light results: it is logged and skipped.
 *
 * @param target - A URL that already passed validation, SSRF and allowlist checks
 *   (for "code": a repo URL that passed parseGithubRepo).
 * @param type - The scan type stored on the Scan.
 * @param hooks - Code scans only: callbacks such as onCommit.
 * @returns All findings for this scan.
 * @throws Only if the light nuclei run (or, for "code", any step) fails.
 * @example
 * const findings = await runScanPipeline("https://demo.owasp-juice.shop", "light");
 */
export async function runScanPipeline(
  target: string,
  type: ScanType,
  hooks: CodeScanHooks = {},
): Promise<ParsedFinding[]> {
  if (type === "code") return runCodeScan(target, hooks);

  const light = await runNuclei(target);
  if (type === "light") return light;

  try {
    console.info(`[scan] katana start (headless=${String(env.KATANA_HEADLESS)})`);
    const raw = await runKatana(target, { headless: env.KATANA_HEADLESS });
    const urls = filterCrawledUrls(target, raw);
    console.info(`[scan] katana: ${raw.length} raw -> ${urls.length} URLs for DAST`);

    const dast = await runNucleiDast(urls, target);
    return dedupeFindings([...light, ...dast]);
  } catch (err: unknown) {
    console.error("[scan] crawl/DAST failed, keeping light results:", err);
    return light;
  }
}