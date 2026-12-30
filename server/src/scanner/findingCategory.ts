// Picks a finding's vulnerability category from its Nuclei tags.
// The client shows a plain-language explanation + fix per category, so DAST
// findings (sqli-error-based, lfi-keyed, ...) stop repeating only their title.

/** Categories that have an explanation in the client. Order = priority. */
export const FINDING_CATEGORIES = ["sqli", "xss", "lfi", "open-redirect", "crlf"] as const;

/** One finding category, as stored on the Finding document. */
export type FindingCategory = (typeof FINDING_CATEGORIES)[number];

/**
 * Nuclei tag -> category. Tags checked against projectdiscovery/nuclei-templates
 * (dast/ and the light scan's templates) on 30 Dec 2026.
 */
const TAG_TO_CATEGORY: ReadonlyMap<string, FindingCategory> = new Map<string, FindingCategory>([
  ["sqli", "sqli"],
  ["xss", "xss"],
  ["rxss", "xss"],
  ["lfi", "lfi"],
  ["lfr", "lfi"],
  ["pathtraversal", "lfi"],
  ["redirect", "open-redirect"],
  ["crlf", "crlf"],
]);

/**
 * Template-id words -> category, for results that arrive without tags.
 * Matched as whole "-"-separated words, so "xss" does not match "xssi-foo".
 */
const ID_WORD_TO_CATEGORY: ReadonlyMap<string, FindingCategory> = new Map<string, FindingCategory>([
  ["sqli", "sqli"],
  ["sql", "sqli"],
  ["xss", "xss"],
  ["lfi", "lfi"],
  ["traversal", "lfi"],
  ["redirect", "open-redirect"],
  ["crlf", "crlf"],
]);

/**
 * Normalises Nuclei's `info.tags`, which can be a list or one
 * comma-separated string depending on the template and version.
 *
 * @param raw - The untrusted `info.tags` value from a JSONL line.
 * @returns Lower-case, trimmed tags; empty when the value has another shape.
 * @example
 * readTags("sqli, dast"); // ["sqli", "dast"]
 * readTags(["XSS"]);      // ["xss"]
 * readTags(42);           // []
 */
export function readTags(raw: unknown): readonly string[] {
  const parts: readonly unknown[] =
    typeof raw === "string" ? raw.split(",") : Array.isArray(raw) ? raw : [];
  return parts
    .filter((t: unknown): t is string => typeof t === "string")
    .map((t: string): string => t.trim().toLowerCase())
    .filter((t: string): boolean => t.length > 0);
}

/**
 * Returns the highest-priority category among the given candidates.
 * Priority is the order of FINDING_CATEGORIES (sqli before xss, ...).
 */
function pickByPriority(found: ReadonlySet<FindingCategory>): FindingCategory | undefined {
  return FINDING_CATEGORIES.find((c: FindingCategory): boolean => found.has(c));
}

/**
 * Maps a Nuclei result to one finding category: tags first, then the
 * words of the template id as a fallback.
 *
 * @param templateId - Nuclei's `template-id`, e.g. "sqli-error-based".
 * @param tags - Normalised tags from {@link readTags}.
 * @returns The category, or undefined when none of ours fits (e.g. headers).
 * @example
 * categorize("lfi-keyed", ["dast", "pathtraversal", "lfi"]); // "lfi"
 * categorize("open-redirect-generic", []);                   // "open-redirect"
 * categorize("http-missing-security-headers", ["misconfig"]); // undefined
 */
export function categorize(templateId: string, tags: readonly string[]): FindingCategory | undefined {
  const fromTags = new Set<FindingCategory>();
  for (const tag of tags) {
    const c: FindingCategory | undefined = TAG_TO_CATEGORY.get(tag);
    if (c !== undefined) fromTags.add(c);
  }
  const byTag: FindingCategory | undefined = pickByPriority(fromTags);
  if (byTag !== undefined) return byTag;

  const fromId = new Set<FindingCategory>();
  for (const word of templateId.toLowerCase().split("-")) {
    const c: FindingCategory | undefined = ID_WORD_TO_CATEGORY.get(word);
    if (c !== undefined) fromId.add(c);
  }
  return pickByPriority(fromId);
}
