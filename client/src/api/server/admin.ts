// client/src/api/server/admin.ts
// SERVER-side admin calls (forwards the browser's cookies to Express).
import "server-only";
import { serverFetch } from "@/api/server";
import type { AllowlistResponse, AllowlistRow } from "@/types/allowlist";

/**
 * Lists every host that may be scanned (env + database), sorted by hostname.
 * @returns The rows of GET /admin/allowlist.
 * @throws {ApiError} 403 when the user is not an admin, or on any other non-2xx status.
 * @example
 * const hosts = await listAllowlist();
 * hosts.filter((h) => h.source === "db").length; // hosts added from the page
 */
export async function listAllowlist(): Promise<readonly AllowlistRow[]> {
  const { hosts } = await serverFetch<AllowlistResponse>("/admin/allowlist");
  return hosts;
}
