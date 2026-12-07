/** Max URLs passed to `nuclei -dast` per scan. */
export const MAX_DAST_URLS = 50;

/** Substrings that mark URLs not worth fuzzing (websockets, Angular templates). */
const BLOCKED_SUBSTRINGS = ["socket.io", "%7B%7B", "{{"] as const;

/** Only these protocols are scanned. */
const ALLOWED_PROTOCOLS: ReadonlySet<string> = new Set<string>(["http:", "https:"]);

/**
 * Parses a string as an absolute URL.
 *
 * @param value - The string to parse.
 * @returns The parsed URL, or null if it is not a valid absolute URL.
 */
function tryParseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

/**
 * Cleans the raw output of katana before it goes to `nuclei -dast`:
 * drops invalid URLs, other hosts, non-http(s), websocket and template URLs,
 * removes the #hash, dedupes and caps the result.
 * The target itself must already have passed the SSRF + allowlist checks;
 * keeping only its hostname means no extra check per URL is needed.
 *
 * @param targetUrl - The validated scan target.
 * @param rawUrls - Lines printed by katana.
 * @returns At most MAX_DAST_URLS unique URLs on the target's host.
 */
export function filterCrawledUrls(
  targetUrl: string,
  rawUrls: readonly string[],
): readonly string[] {
  const target = tryParseUrl(targetUrl);
  if (target === null) return [];

  const seen = new Set<string>();

  for (const raw of rawUrls) {
    if (seen.size >= MAX_DAST_URLS) break;

    const url = tryParseUrl(raw.trim());
    if (url === null) continue;
    if (!ALLOWED_PROTOCOLS.has(url.protocol)) continue;
    if (url.hostname !== target.hostname) continue;
    if (BLOCKED_SUBSTRINGS.some((s: string): boolean => url.href.includes(s))) continue;

    url.hash = "";
    seen.add(url.href);
  }

  return [...seen];
}
