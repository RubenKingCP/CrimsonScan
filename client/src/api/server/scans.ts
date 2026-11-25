import "server-only";
import {serverFetch} from "@/api/server";
import type { ScanDetails, ScanPage } from "@/types/scan";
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