import type { CodeLink, CodeRoute } from "../types/codeMap.js";
import { permalink, type ScannedCommit } from "./semgrepFindings.js";

/**
 * Families of weaknesses that a website test and a code rule can both report.
 * A website SQL injection probe and a code rule for a MongoDB $where both mean
 * "outside data changes a database query", so they share "query-injection".
 */
export const WEAKNESS_FAMILIES = [
  "query-injection",
  "code-injection",
  "command-injection",
  "xss",
  "path-traversal",
  "open-redirect",
  "crlf",
  "ssrf",
  "xxe",
] as const;

/** One of {@link WEAKNESS_FAMILIES}. */
export type WeaknessFamily = (typeof WEAKNESS_FAMILIES)[number];

/** CWE number -> family. Only CWEs that a request to one URL can reveal. */
const CWE_FAMILY: Readonly<Record<number, WeaknessFamily>> = {
  89: "query-injection", 564: "query-injection", 943: "query-injection",
  94: "code-injection", 95: "code-injection", 1336: "code-injection",
  77: "command-injection", 78: "command-injection",
  79: "xss", 80: "xss", 83: "xss",
  22: "path-traversal", 23: "path-traversal", 73: "path-traversal", 98: "path-traversal",
  601: "open-redirect",
  93: "crlf", 113: "crlf",
  918: "ssrf",
  611: "xxe",
};

/** Rule id words -> family, for nuclei templates without a CWE. First match wins. */
const RULE_FAMILY: readonly (readonly [RegExp, WeaknessFamily])[] = [
  [/sqli|sql-injection|nosql/i, "query-injection"],
  [/ssti|code-injection|eval|rce/i, "code-injection"],
  [/cmdi|command-injection|os-command/i, "command-injection"],
  [/xss/i, "xss"],
  [/lfi|path-traversal|file-inclusion|directory-traversal/i, "path-traversal"],
  [/redirect/i, "open-redirect"],
  [/crlf|header-injection/i, "crlf"],
  [/ssrf/i, "ssrf"],
  [/xxe/i, "xxe"],
];

/**
 * The weakness family of a finding, from its CWE, or else from its rule id.
 *
 * @param cweId - e.g. "CWE-89" (optional: many nuclei templates have none).
 * @param ruleId - e.g. "sqli-error-based".
 * @returns The family, or null for things a code location can't explain (missing headers etc.).
 * @example
 * weaknessFamily("CWE-943", "cs-nosql-where-injection"); // "query-injection"
 * weaknessFamily(undefined, "sqli-error-based"); // "query-injection"
 * weaknessFamily(undefined, "http-missing-security-headers"); // null
 */
export function weaknessFamily(cweId: string | undefined, ruleId: string): WeaknessFamily | null {
  const n: number = Number(cweId?.match(/^CWE-(\d+)$/i)?.[1] ?? Number.NaN);
  const byCwe: WeaknessFamily | undefined = CWE_FAMILY[n];
  if (byCwe !== undefined) return byCwe;
  return RULE_FAMILY.find(([re]): boolean => re.test(ruleId))?.[1] ?? null;
}

/**
 * The path part of a finding URL, split into decoded segments.
 * "https://x/allocations/2?threshold=1" -> ["allocations", "2"].
 *
 * @param url - A website finding's URL.
 * @returns The segments, or null if the URL can't be parsed.
 */
function urlSegments(url: string): readonly string[] | null {
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return null;
  }
  return pathname
    .split("/")
    .filter((s: string): boolean => s !== "")
    .map((s: string): string => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s; // a broken %-escape stays as it is
      }
    });
}

/**
 * How well an Express pattern matches URL segments.
 * Static segment = 2 points, ":param" = 1, "*" = 0 (matches the rest).
 *
 * @param pattern - e.g. "/allocations/:userId".
 * @param segments - From {@link urlSegments}.
 * @returns The score, or -1 when it does not match.
 */
function matchScore(pattern: string, segments: readonly string[]): number {
  const parts: readonly string[] = pattern.split("/").filter((s: string): boolean => s !== "");
  let score = 0;
  for (const [i, part] of parts.entries()) {
    if (part === "*") return score; // the rest of the URL, whatever it is
    const seg: string | undefined = segments[i];
    if (part.startsWith(":")) {
      const optional: boolean = part.endsWith("?");
      if (seg === undefined) return optional ? score : -1;
      score += 1;
    } else if (seg === part) {
      score += 2;
    } else {
      return -1;
    }
  }
  return segments.length <= parts.length ? score : -1;
}

/**
 * The routes that answer a URL, like Express would pick them, but for every method:
 * website findings don't say whether the request was a GET or a POST.
 * When several patterns match, only the most specific ones are kept
 * ("/users/me" wins over "/users/:id").
 *
 * @param url - A website finding's URL.
 * @param routes - The code scan's route map.
 * @returns The best matching routes (empty when none matches).
 * @example
 * matchRoutes("https://ng.example/allocations/2", routes); // [{ method: "get", pattern: "/allocations/:userId", ... }]
 */
export function matchRoutes(url: string, routes: readonly CodeRoute[]): CodeRoute[] {
  const segments: readonly string[] | null = urlSegments(url);
  if (segments === null) return [];
  const scored = routes
    .map((route: CodeRoute): { readonly route: CodeRoute; readonly score: number } => ({ route, score: matchScore(route.pattern, segments) }))
    .filter(({ score }): boolean => score >= 0);
  const best: number = Math.max(-1, ...scored.map(({ score }): number => score));
  return scored.filter(({ score }): boolean => score === best).map(({ route }): CodeRoute => route);
}

/** A website finding, only the fields linking reads. */
export type WebsiteFindingRef = {
  readonly url: string;
  readonly ruleId: string;
  readonly cweId?: string | undefined;
};

/** A stored code finding, only the fields linking reads. */
export type CodeFindingRef = {
  readonly id: string;
  readonly ruleId: string;
  readonly title: string;
  readonly cweId?: string | undefined;
  readonly filePath: string;
  readonly lineNumber: number;
  readonly endLineNumber: number;
  readonly url: string;
};

/** At most this many links per website finding. */
export const MAX_LINKS_PER_FINDING = 10;

/**
 * Links one website finding to code: a POSSIBLE cause, never a proven one.
 * 1. The URL path picks the routes (method ignored, see {@link matchRoutes}).
 * 2. Each route's handler is a "handler" link: the code that answers that URL.
 * 3. Code findings in the route's files with the same weakness family are "finding" links:
 *    e.g. sqli on /allocations/2 -> the $where injection in allocations-dao.js.
 *
 * @param finding - The website finding.
 * @param routes - The code scan's routes.
 * @param codeFindings - The code scan's findings.
 * @param commit - The scanned commit, for the handler permalinks.
 * @returns Finding links first, then handler links, at most {@link MAX_LINKS_PER_FINDING}.
 * @example
 * linkFinding({ url: "https://ng.example/allocations/2", ruleId: "sqli-error-based" }, routes, codeFindings, commit);
 * // [{ kind: "finding", filePath: "app/data/allocations-dao.js", lineNumber: 77, ... }, { kind: "handler", ... }]
 */
export function linkFinding(
  finding: WebsiteFindingRef,
  routes: readonly CodeRoute[],
  codeFindings: readonly CodeFindingRef[],
  commit: ScannedCommit,
): CodeLink[] {
  const matched: readonly CodeRoute[] = matchRoutes(finding.url, routes);
  if (matched.length === 0) return [];

  const family: WeaknessFamily | null = weaknessFamily(finding.cweId, finding.ruleId);
  const findingLinks: CodeLink[] = [];
  const handlerLinks: CodeLink[] = [];
  const seen = new Set<string>();

  for (const route of matched) {
    const files: ReadonlySet<string> = new Set(route.files);
    if (family !== null) {
      for (const cf of codeFindings) {
        if (!files.has(cf.filePath) || seen.has(cf.id)) continue;
        if (weaknessFamily(cf.cweId, cf.ruleId) !== family) continue;
        seen.add(cf.id);
        findingLinks.push({
          kind: "finding",
          method: route.method,
          routePattern: route.pattern,
          filePath: cf.filePath,
          lineNumber: cf.lineNumber,
          endLineNumber: cf.endLineNumber,
          url: cf.url,
          codeFindingId: cf.id,
          ruleId: cf.ruleId,
          title: cf.title,
        });
      }
    }
    const handlerKey = `${route.handlerFile}:${String(route.handlerLine)}`;
    if (!seen.has(handlerKey)) {
      seen.add(handlerKey);
      handlerLinks.push({
        kind: "handler",
        method: route.method,
        routePattern: route.pattern,
        filePath: route.handlerFile,
        lineNumber: route.handlerLine,
        endLineNumber: route.handlerLine,
        url: permalink(commit, route.handlerFile, route.handlerLine, route.handlerLine),
      });
    }
  }
  return [...findingLinks, ...handlerLinks].slice(0, MAX_LINKS_PER_FINDING);
}
