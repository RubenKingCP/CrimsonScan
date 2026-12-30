// client/src/api/admin.ts
// BROWSER-side admin calls (the session cookie is sent with credentials: "include").
import { apiFetch, apiFetchRequired } from "./client";
import type { AddHostResponse } from "@/types/allowlist";

/**
 * Adds one host to the scan allowlist.
 * @param hostname - A bare hostname, e.g. "shop.example.com".
 * @param note - Optional reason, e.g. "teacher's demo". Left out of the body when empty.
 * @returns The stored id and hostname.
 * @throws {ApiError} 400 bad hostname, 403 not an admin, 409 already listed.
 * @example
 * const { id } = await addAllowedHost("demo.owasp-juice.shop", "course demo");
 */
export function addAllowedHost(hostname: string, note: string): Promise<AddHostResponse> {
  const trimmedNote: string = note.trim();
  return apiFetchRequired<AddHostResponse>("/admin/allowlist", {
    method: "POST",
    body: trimmedNote === "" ? { hostname } : { hostname, note: trimmedNote },
  });
}

/**
 * Removes one database host from the allowlist (env hosts can't be removed).
 * @param id - The row's id from GET /admin/allowlist.
 * @returns Resolves on 204.
 * @throws {ApiError} 403 not an admin, 404 already gone.
 * @example
 * await removeAllowedHost("6650f1c2a1b2c3d4e5f60718");
 */
export async function removeAllowedHost(id: string): Promise<void> {
  await apiFetch<void>(`/admin/allowlist/${encodeURIComponent(id)}`, { method: "DELETE" });
}
