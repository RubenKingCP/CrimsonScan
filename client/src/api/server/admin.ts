import "server-only";
import { serverFetch } from "@/api/server";
import type { AllowedHosts } from "@/types/admin";

/**
 * Lists every site that may be scanned. Admins only.
 * @throws {ApiError} 404 if the user is not an admin.
 *
 * @example
 * const { hosts, fixedHosts } = await listAllowedHosts();
 */
export function listAllowedHosts(): Promise<AllowedHosts> {
  return serverFetch<AllowedHosts>("/admin/hosts");
}
