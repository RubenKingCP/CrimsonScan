/** HTTP methods a route can be declared with. "all" = Express `app.all()`, any method. */
export const ROUTE_METHODS = ["get", "post", "put", "patch", "delete", "all"] as const;

/** "get" | "post" | "put" | "patch" | "delete" | "all" */
export type RouteMethod = (typeof ROUTE_METHODS)[number];

/**
 * One route of the scanned app, found by the cs-route rules.
 * Only WHERE things are (paths and line numbers), never the code itself.
 */
export type CodeRoute = {
  readonly method: RouteMethod;
  /** Express path with any `app.use("/prefix", router)` prefix applied, e.g. "/allocations/:userId". */
  readonly pattern: string;
  /** Where the route is declared, e.g. "app/routes/index.js" line 63. */
  readonly file: string;
  readonly line: number;
  /** Where the handler function is defined (same as file/line when it could not be found). */
  readonly handlerFile: string;
  readonly handlerLine: number;
  /** Files whose code findings can belong to this route: the handler's file and the local files it imports. */
  readonly files: readonly string[];
};

/** Why a code location is linked to a website finding. */
export const CODE_LINK_KINDS = ["handler", "finding"] as const;

/** "handler" = the function that answers that URL; "finding" = a Semgrep finding in that code with a matching CWE. */
export type CodeLinkKind = (typeof CODE_LINK_KINDS)[number];

/** One "possible cause in code" for a website finding. Stored on the website Finding. */
export type CodeLink = {
  readonly kind: CodeLinkKind;
  readonly method: RouteMethod;
  readonly routePattern: string;
  readonly filePath: string;
  readonly lineNumber: number;
  readonly endLineNumber: number;
  /** GitHub permalink pinned to the scanned commit. */
  readonly url: string;
  /** kind "finding" only: the code finding's id, rule and title. */
  readonly codeFindingId?: string;
  readonly ruleId?: string;
  readonly title?: string;
};
