// Imports
import { ApiError, isErrorBody } from "./error";

/**
 * Base URL of the CrimsonScan API.
 * Read from `NEXT_PUBLIC_API_URL`; falls back to the local dev server.
 */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** Options for {@link api}. `body` is sent as JSON when present. */
export type Options = { readonly method?: "GET" | "POST" | "PATCH" | "DELETE"; readonly body?: unknown };


/**
 * Calls the CrimsonScan API with the session cookie attached.
 *
 * @typeParam T - Expected shape of the JSON response body. Not checked at runtime.
 * @param path - API path starting with "/", e.g. "/scans" or "/scans/123".
 * @param options - HTTP method (default "GET") and an optional JSON body.
 * @returns The parsed JSON body, or `undefined` for 204 No Content.
 * @throws {ApiError} If the response status is not 2xx.
 * @throws {TypeError} If the network request itself fails (offline, CORS, DNS).
 */
export async function apiFetch<T = unknown>(path: string, { method = "GET", body }: Options = {}): Promise<T | undefined> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    credentials: "include",
        ...(body !== undefined
      ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
      : {}),
  });

  // Check if its 204 content
  if (res.status === 204) {
    return undefined;
  }


  const data: unknown = await res.json().catch(() => undefined);
  if (!res.ok) {
    const message: string = isErrorBody(data) ? data.error : "Something went wrong. Please try again.";
    throw new ApiError(message, res.status);
  }
  return data as T;
}

/**
 * Like the above but for endpoints that must return a JSON body. Throws an error if the response is 204 No Content.
 *
 * @typeParam T - Expected shape of the JSON response body. Not checked at runtime.
 * @param path - API path starting with "/", e.g. "/scans" or "/scans/123".
 * @param options - HTTP method (default "GET") and an optional JSON body.
 * @returns The parsed JSON body.
 * @throws {ApiError} if body is missing or the response status is not 2xx.
 * @throws {TypeError} if the network request itself fails (offline, CORS, DNS).
 */

export async function apiFetchRequired<T = unknown>(path: string, options: Options = {}): Promise<T> {
  const data: T | undefined = await apiFetch<T>(path, options);
  if (data === undefined) {
    throw new ApiError("Unexpected response from server. Please try again!", 500);
  }
  return data;
}