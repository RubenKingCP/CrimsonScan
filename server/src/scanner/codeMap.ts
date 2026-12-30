import path from "node:path";
import { ROUTE_METHODS, type CodeRoute, type RouteMethod } from "../types/codeMap.js";
import type { SemgrepResult } from "./semgrep.js";
import { cleanRepoPath, shortRuleId } from "./semgrepFindings.js";

/** At most this many routes are kept for one code scan (keeps the Scan document small). */
export const MAX_ROUTES = 500;

/** How deep `app.use("/a", router)` mounts are followed (a -> b -> c). Also stops cycles. */
const MAX_MOUNT_DEPTH = 5;

/** File endings tried when an import has none: require("./allocations") -> allocations.js. */
const SOURCE_EXTENSIONS = [".js", ".ts", ".mjs", ".cjs", ".jsx", ".tsx"] as const;

/** A JS/TS identifier, optionally dotted: "allocationsHandler.displayAllocations". */
const HANDLER_NAME = /^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*$/;

/** One cs-* result, reduced to what the map needs. */
type MapHit = {
  readonly file: string;
  readonly line: number;
  readonly message: string;
};

/** Hits grouped by rule id, e.g. "cs-route" -> [...]. */
type HitsByRule = ReadonlyMap<string, readonly MapHit[]>;

/** file -> (name -> value). Used for binds (name -> file) and defs (name -> line). */
type PerFile<V> = Map<string, Map<string, V>>;

/**
 * Groups the results of our own cs-* rules by rule id.
 * Results of other rules (opengrep-rules, cs-nosql-where-injection) are skipped:
 * those are findings, not structure.
 *
 * @param results - All results of one Semgrep run.
 * @returns cs-* hits by rule id, with clean repo paths.
 */
function groupMapHits(results: readonly SemgrepResult[]): HitsByRule {
  const byRule = new Map<string, MapHit[]>();
  for (const r of results) {
    const rule: string = shortRuleId(r.check_id);
    if (!rule.startsWith("cs-") || r.extra.metadata?.category === "security") continue;
    const file: string | null = cleanRepoPath(r.path);
    if (file === null) continue;
    const list: MapHit[] = byRule.get(rule) ?? [];
    list.push({ file, line: r.start.line, message: r.extra.message.trim() });
    byRule.set(rule, list);
  }
  return byRule;
}

/**
 * Finds the repo file that a relative import points to.
 * Only "./" and "../" imports are followed: packages (express, mongodb) are not the user's code.
 * TypeScript ESM writes "./x.js" for the file x.ts, so ".js" is also tried as ".ts".
 *
 * @param fromFile - The importing file, e.g. "app/routes/index.js".
 * @param spec - The import string, e.g. "./allocations".
 * @param knownFiles - Every file Semgrep reported something in.
 * @returns The imported file, or null if it is a package, leaves the repo or is unknown.
 * @example
 * resolveImport("app/routes/index.js", "./allocations", new Set(["app/routes/allocations.js"])); // "app/routes/allocations.js"
 * resolveImport("app/routes/index.js", "express", files); // null
 */
export function resolveImport(fromFile: string, spec: string, knownFiles: ReadonlySet<string>): string | null {
  if (!spec.startsWith("./") && !spec.startsWith("../")) return null;
  const base: string | null = cleanRepoPath(path.posix.join(path.posix.dirname(fromFile), spec));
  if (base === null) return null;

  const withoutJs: string = base.replace(/\.(m|c)?js$/, "");
  const candidates: readonly string[] = [
    base,
    ...SOURCE_EXTENSIONS.map((ext: string): string => `${base}${ext}`),
    ...SOURCE_EXTENSIONS.map((ext: string): string => `${withoutJs}${ext}`),
    ...SOURCE_EXTENSIONS.map((ext: string): string => `${base}/index${ext}`),
  ];
  return candidates.find((c: string): boolean => knownFiles.has(c)) ?? null;
}

/**
 * Joins a mount prefix and a route path the way Express does.
 *
 * @param prefix - e.g. "/tutorial" or "" for none.
 * @param routePath - e.g. "/" or "/a01".
 * @returns e.g. "/tutorial" or "/tutorial/a01".
 * @example
 * joinRoutePath("/tutorial", "/"); // "/tutorial"
 */
export function joinRoutePath(prefix: string, routePath: string): string {
  const joined: string = `${prefix.replace(/\/+$/, "")}/${routePath.replace(/^\/+/, "")}`;
  return joined.length > 1 ? joined.replace(/\/+$/, "") : "/";
}

/**
 * Splits "get|/allocations/:userId|allocationsHandler.displayAllocations".
 * The path is the middle part, so a "|" inside it can't shift the fields.
 *
 * @param message - The cs-route message.
 * @returns Method, path and handler, or null if the message is not a route.
 */
function parseRouteMessage(
  message: string,
): { readonly method: RouteMethod; readonly routePath: string; readonly handler: string } | null {
  const parts: readonly string[] = message.split("|");
  if (parts.length < 3) return null;
  const method: string = (parts[0] ?? "").toLowerCase();
  const handler: string = parts.at(-1) ?? "";
  const routePath: string = parts.slice(1, -1).join("|");
  const known: RouteMethod | undefined = ROUTE_METHODS.find((m: RouteMethod): boolean => m === method);
  if (known === undefined || !routePath.startsWith("/")) return null;
  if (handler !== "-" && !HANDLER_NAME.test(handler)) return null;
  return { method: known, routePath, handler };
}

/**
 * Builds the route map of a repo from the cs-* rule results
 * (rules/crimsonscan-code-map.yaml). For every route it finds:
 * 1. the full path, with `app.use("/prefix", router)` prefixes applied;
 * 2. the handler's definition: "x.displayAllocations" -> the file that defines
 *    displayAllocations among the route file and the files it imports;
 * 3. the files whose findings may belong to it: the handler's file + its local imports
 *    (index.js -> allocations.js -> allocations-dao.js on NodeGoat = 2 import levels).
 * Stores no code: only paths, names and line numbers.
 *
 * @param results - All results of one Semgrep run (other rules are ignored).
 * @returns The routes, at most {@link MAX_ROUTES}.
 * @example
 * const routes = buildCodeMap(await runSemgrep(dir));
 * // [{ method: "get", pattern: "/allocations/:userId", handlerFile: "app/routes/allocations.js", ... }]
 */
export function buildCodeMap(results: readonly SemgrepResult[]): CodeRoute[] {
  const hits: HitsByRule = groupMapHits(results);
  const all = (rule: string): readonly MapHit[] => hits.get(rule) ?? [];
  const knownFiles: ReadonlySet<string> = new Set([...hits.values()].flat().map((h: MapHit): string => h.file));

  // file -> local files it imports
  const imports = new Map<string, Set<string>>();
  for (const h of all("cs-import")) {
    const target: string | null = resolveImport(h.file, h.message, knownFiles);
    if (target === null || target === h.file) continue;
    const set: Set<string> = imports.get(h.file) ?? new Set<string>();
    set.add(target);
    imports.set(h.file, set);
  }
  const importsOf = (file: string): readonly string[] => [...(imports.get(file) ?? [])];

  // file -> (name -> local file it was imported from)
  const binds: PerFile<string> = new Map();
  for (const h of all("cs-bind")) {
    const [name, spec] = h.message.split("|");
    if (name === undefined || spec === undefined) continue;
    const target: string | null = resolveImport(h.file, spec, knownFiles);
    if (target === null) continue;
    const names: Map<string, string> = binds.get(h.file) ?? new Map<string, string>();
    names.set(name, target);
    binds.set(h.file, names);
  }

  // file -> (function name -> first line where it is defined)
  const defs: PerFile<number> = new Map();
  for (const h of all("cs-function")) {
    const names: Map<string, number> = defs.get(h.file) ?? new Map<string, number>();
    if (!names.has(h.message)) names.set(h.message, h.line);
    defs.set(h.file, names);
  }

  // router file -> [{ parent file, prefix }]
  const mounts = new Map<string, { readonly parent: string; readonly prefix: string }[]>();
  for (const h of all("cs-mount")) {
    const [prefix, router] = h.message.split("|");
    if (prefix === undefined || router === undefined) continue;
    const routerFile: string | undefined = binds.get(h.file)?.get(router);
    if (routerFile === undefined || routerFile === h.file) continue;
    const list = mounts.get(routerFile) ?? [];
    list.push({ parent: h.file, prefix });
    mounts.set(routerFile, list);
  }

  /** Every full prefix a file's routes live under ("" when it is not mounted). */
  const prefixesOf = (file: string, depth: number): readonly string[] => {
    const own = mounts.get(file);
    if (own === undefined || depth >= MAX_MOUNT_DEPTH) return [""];
    return own.flatMap(({ parent, prefix }): string[] =>
      prefixesOf(parent, depth + 1).map((outer: string): string => joinRoutePath(outer, prefix)),
    );
  };

  /** Where `handler` is defined, looked up from the route's file. */
  const findHandler = (file: string, line: number, handler: string): { readonly file: string; readonly line: number } => {
    if (handler === "-") return { file, line }; // inline function: handled right there
    const parts: readonly string[] = handler.split(".");
    const name: string = parts.at(-1) ?? handler;
    const head: string = parts[0] ?? handler;
    const boundFile: string | undefined = binds.get(file)?.get(head);
    const searchOrder: readonly string[] = [
      ...(boundFile !== undefined ? [boundFile] : []),
      file,
      ...importsOf(file),
    ];
    for (const candidate of searchOrder) {
      const defLine: number | undefined = defs.get(candidate)?.get(name);
      if (defLine !== undefined) return { file: candidate, line: defLine };
    }
    return { file, line }; // not found: point at the route itself
  };

  const routes: CodeRoute[] = [];
  const seen = new Set<string>();
  for (const h of [...all("cs-route"), ...all("cs-route-inline")]) {
    const parsed = parseRouteMessage(h.message);
    if (parsed === null) continue;
    const handlerAt = findHandler(h.file, h.line, parsed.handler);
    const files: readonly string[] = [...new Set([handlerAt.file, ...importsOf(handlerAt.file)])];

    for (const prefix of prefixesOf(h.file, 0)) {
      const pattern: string = joinRoutePath(prefix, parsed.routePath);
      const key = `${parsed.method}|${pattern}|${h.file}|${String(h.line)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      routes.push({
        method: parsed.method,
        pattern,
        file: h.file,
        line: h.line,
        handlerFile: handlerAt.file,
        handlerLine: handlerAt.line,
        files,
      });
    }
  }

  return routes
    .sort((a: CodeRoute, b: CodeRoute): number => a.file.localeCompare(b.file) || a.line - b.line)
    .slice(0, MAX_ROUTES);
}
