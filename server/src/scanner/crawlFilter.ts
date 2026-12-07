/** Max URLs passed to `nuclei -dast` per scan. */
export const MAX_DAST_URLS = 50;

/** Value put into empty query params so nuclei -dast has something to fuzz. */
const EMPTY_PARAM_FILL = "test";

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
 * Gives every empty query param a placeholder value, in place.
 * nuclei -dast skips params with an empty value (e.g. `search?q=`).
 *
 * @param url - The URL to change.
 */
function fillEmptyParams(url: URL): void {
  const emptyKeys: readonly string[] = [...url.searchParams]
    .filter(([, value]: [string, string]): boolean => value === "")
    .map(([key]: [string, string]): string => key);

  for (const key of emptyKeys) {
    url.searchParams.set(key, EMPTY_PARAM_FILL);
  }
}

/**
 * Cleans the raw output of katana before it goes to `nuclei -dast`:
 * drops invalid URLs, other hosts, non-http(s), websocket and template URLs,
 * fills empty query params, removes the #hash, dedupes and caps the result.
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

    fillEmptyParams(url);
    url.hash = "";
    seen.add(url.href);
  }

  return [...seen];
}