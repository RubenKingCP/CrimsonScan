import "server-only";
import {serverFetch} from "@/api/server";
import type { ScanDetails, ScanListRow, ScanPage } from "@/types/scan";
import { ApiError } from "../error";

export async function listScans(page: number, limit: number): Promise<ScanPage> {
    const queryParams = new URLSearchParams({ page: page.toString(), limit: limit.toString() });
    const response = await serverFetch<ScanPage>(`/scans?${queryParams.toString()}`);
    return response;
}

export async function getScan(id: string): Promise<ScanDetails | null> {
  try {
    // encodeURIComponent: the id comes from the URL, never paste it raw into a path.
    return await serverFetch<ScanDetails>(`/scans/${encodeURIComponent(id)}`);
  } catch (err: unknown) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

/**
 * The user's finished code scans (newest first), for the "link to code" picker.
 * Only the first 50: older ones are replaced by a re-scan of the same repo anyway.
 * @returns Completed code scans.
 * @throws {ApiError} if the request fails.
 * @example
 * const codeScans = await listCodeScans(); // [{ _id, target: "https://github.com/OWASP/NodeGoat", ... }]
 */
export async function listCodeScans(): Promise<readonly ScanListRow[]> {
  const queryParams = new URLSearchParams({ page: "1", limit: "50", type: "code" });
  const response = await serverFetch<ScanPage>(`/scans?${queryParams.toString()}`);
  return response.scans.filter((s: ScanListRow): boolean => s.status === "completed");
}
