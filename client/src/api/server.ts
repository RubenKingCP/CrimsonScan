// client/src/api/server.ts
import "server-only";
import { cookies } from "next/headers";
import { API_URL } from "@/api/client";
import { ApiError, isErrorBody } from "@/api/error";

/**
 * Server-component fetch: forwards the browser's cookies to Express.
 * @param path - API path, e.g. "/auth/me".
 * @returns The parsed JSON body.
 * @throws {ApiError} On any non-2xx status.
 */
export async function serverFetch<T>(path: string): Promise<T> {
  const cookieStore = await cookies();
  const cookieName = cookieStore.toString();
  const headers: HeadersInit = cookieName ? { cookie: cookieName } : {};

  const res: Response = await fetch(`${API_URL}${path}`, {
    headers,
    cache: "no-store",
  });

  const data: unknown = await res.json().catch(() => undefined);

  if (!res.ok) {
    const message: string = isErrorBody(data) ? data.error : "Something went wrong. Please try again.";
    throw new ApiError(message, res.status);
  }

  return data as T;
}