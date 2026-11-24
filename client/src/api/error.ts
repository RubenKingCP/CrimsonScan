/**
 * Thrown by api when the server answers with a non-2xx status.
 * `message` is the server's `error` text (or a generic fallback),
 * and `status` is the HTTP status code (e.g. 401, 404, 409).
 */
export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

export type ErrorBody = { readonly error: string };

/** True if a parsed response body looks like `{ error: string }`. */
export function isErrorBody(x: unknown): x is ErrorBody {
  return typeof x === "object" && x !== null && "error" in x && typeof x.error === "string";
}