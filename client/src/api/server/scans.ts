import "server-only";
import {serverFetch} from "@/api/server";
import type { ScanPage } from "@/types/scan";

export async function listScans(page: number, limit: number): Promise<ScanPage> {
    const queryParams = new URLSearchParams({ page: page.toString(), limit: limit.toString() });
    const response = await serverFetch<ScanPage>(`/scans?${queryParams.toString()}`);
    return response;
}