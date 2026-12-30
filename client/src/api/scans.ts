import { apiFetch, apiFetchRequired } from "./client";
import type { CreateScanResponse, ScanDetails, ScanPage, ScanType } from "../types/scan";

/** Filters for GET /scans. */
type ListScansQuery = {
    readonly page?: number;
    readonly limit?: number;
}

function toScansQuery(params: ListScansQuery): string {
    const query = new URLSearchParams();
    if (params.page !== undefined) query.set("page", params.page.toString());
    if (params.limit !== undefined) query.set("limit", params.limit.toString());
    const queryString = query.toString();
    return queryString ? `?${queryString}` : "";
}

/**
 * List scans for the logged-in user, with pagination.
 * @param query - Optional pagination parameters.
 * @returns A page of scans, with a flag indicating if there's a next page.
 * @throws {ApiError} if the request fails due to a server error.
 * @throws {TypeError} if the network request itself fails (offline, CORS, DNS).
 */
export function listScans(query: ListScansQuery = {}): Promise<ScanPage> {
    const queryString: string = toScansQuery(query);
    return apiFetchRequired<ScanPage>(`/scans${queryString}`);
}

/**
 * Get the details of a specific scan, including all its findings.
 * @param scanId - The ID of the scan to retrieve.
 * @returns The full scan details, including findings.
 * @throws {ApiError} if the scan does not exist or does not belong to the logged-in user.
 * @throws {TypeError} if the network request itself fails (offline, CORS, DNS).
 */
export function getScan(scanId: string): Promise<ScanDetails> {
    return apiFetchRequired<ScanDetails>(`/scans/${encodeURIComponent(scanId)}`);
}

/**
 * Starts a new scan for the logged-in user.
 * @param target - Public http(s) URL to scan, or for "code" a public GitHub repo URL.
 * @param type - "light", "standard" or "code".
 * @returns The new scan's id (open it with {@link getScan}).
 * @throws {ApiError} 400 if the URL is invalid or blocked, 409 if a scan is already running.
 * @example
 * const { scanId } = await createScan("https://github.com/OWASP/NodeGoat", "code");
 */
export function createScan(target: string, type: ScanType): Promise<CreateScanResponse> {
    return apiFetchRequired<CreateScanResponse>("/scans", {
        method: "POST",
        body: { target, type },
    });
}

/** 
 * Delete a scan by its ID. Only the owner of the scan can delete it.
 * @param scanId - The ID of the scan to delete.
 * @returns A promise that resolves when the scan is deleted.
 * @throws {ApiError} if the scan does not exist or does not belong to the logged-in user.
 * @throws {TypeError} if the network request itself fails (offline, CORS, DNS).
 */
export async function deleteScan(scanId: string): Promise<void> {
    await apiFetch<void>(`/scans/${encodeURIComponent(scanId)}`, {
        method: "DELETE",
    });
}
