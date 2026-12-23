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
 * Builds the shape of a URL: origin + path + sorted, unique query param names.
 * URLs that differ only in param values or param order have the same shape.
 *
 * @param url - The URL to describe.
 * @returns The shape, e.g. `https://example.com/item?id&sort`.
 */
function getUrlShape(url: URL): string {
  const names: readonly string[] = [...new Set<string>(url.searchParams.keys())]
    .sort()
    .map((name: string): string => encodeURIComponent(name));

  return `${url.origin}${url.pathname}?${names.join("&")}`;
}

/**
 * Picks URLs in turns, one per site section, so the cap covers the whole site.
 * @param urls - Unique URLs, in crawl order.
 * @param max - Max URLs to return.
 * @returns At most `max` URLs, interleaved by first path segment.
 */
function interleaveBySection(urls: readonly string[], max: number): readonly string[] {
  const buckets = new Map<string, string[]>();
  for (const href of urls) {
    const section: string = new URL(href).pathname.split("/")[1] ?? "";
    const bucket = buckets.get(section);
    if (bucket === undefined) buckets.set(section, [href]);
    else bucket.push(href);
  }
  const picked: string[] = [];
  for (let i = 0; picked.length < max; i++) {
    let added = false;
    for (const bucket of buckets.values()) {
      const href = bucket[i];
      if (href !== undefined && picked.length < max) {
        picked.push(href);
        added = true;
      }
    }
    if (!added) break;
  }
  return picked;
}

/**
 * Cleans the raw output of katana before it goes to `nuclei -dast`:
 * drops invalid URLs, other hosts, non-http(s), websocket and template URLs,
 * fills empty query params, removes the #hash and dedupes by shape
 * (see getUrlShape), keeping the first URL of each shape.
 * The cap is applied last and shared between site sections (first path segment).
 * Known limit: sites that route by value (`index.php?page=home` and
 * `index.php?page=admin`) get only the first page tested.
 * The target itself must already have passed the SSRF + allowlist checks;
 * keeping only its hostname means no extra check per URL is needed.
 *
 * @param targetUrl - The validated scan target.
 * @param rawUrls - Lines printed by katana.
 * @returns At most MAX_DAST_URLS URLs on the target's host, one per shape.
 */
export function filterCrawledUrls(
  targetUrl: string,
  rawUrls: readonly string[],
): readonly string[] {
  const target = tryParseUrl(targetUrl);
  if (target === null) return [];

  const urlsByShape = new Map<string, string>();

  for (const raw of rawUrls) {
    const url = tryParseUrl(raw.trim());
    if (url === null) continue;
    if (!ALLOWED_PROTOCOLS.has(url.protocol)) continue;
    if (url.hostname !== target.hostname) continue;
    if (BLOCKED_SUBSTRINGS.some((s: string): boolean => url.href.includes(s))) continue;

    fillEmptyParams(url);
    url.hash = "";

    const shape: string = getUrlShape(url);
    if (!urlsByShape.has(shape)) urlsByShape.set(shape, url.href);
  }

  return interleaveBySection([...urlsByShape.values()], MAX_DAST_URLS);
}