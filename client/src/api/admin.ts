import { apiFetch } from "./client";

/**
 * Adds a site to the list of sites that may be scanned.
 * @param host - "shop.com" or a full URL; the server keeps only the host.
 * @throws {ApiError} 400 if it is not a URL or does not respond, 409 if it is already listed.
 *
 * @example
 * await addAllowedHost("https://shop.com");
 */
export async function addAllowedHost(host: string): Promise<void> {
  await apiFetch("/admin/hosts", { method: "POST", body: { host } });
}

/**
 * Removes a site from the list.
 * @param hostId - The `_id` of the host.
 * @throws {ApiError} 404 if it is already gone.
 *
 * @example
 * await removeAllowedHost(host._id);
 */
export async function removeAllowedHost(hostId: string): Promise<void> {
  await apiFetch(`/admin/hosts/${encodeURIComponent(hostId)}`, { method: "DELETE" });
}
