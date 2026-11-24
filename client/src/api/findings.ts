import { apiFetchRequired } from "./client";
import type { Finding, FindingResponse, FindingStatus } from "@/types/findings";

/**
 * Loads one finding of the logged-in user.
 * @param findingId - The finding's id.
 * @returns The finding.
 * @throws {ApiError} 404 if it doesn't exist or isn't yours.
 */
export async function getFinding(findingId: string): Promise<Finding> {
    const { finding } = await apiFetchRequired<FindingResponse>(`/findings/${encodeURIComponent(findingId)}`);
    return finding;
}

/**
 * Sets a finding's status (open, closed or ignored).
 * @param findingId - The finding's id.
 * @param status - The new status.
 * @returns The updated finding.
 * @throws {ApiError} 400 if the status is invalid, 404 if not found or not yours.
 */
export async function updateFindingStatus(findingId: string, status: FindingStatus): Promise<Finding> {
    const { finding } = await apiFetchRequired<FindingResponse>(`/findings/${encodeURIComponent(findingId)}`, {
        method: "PATCH",
        body: { status }, // plain object: apiFetch stringifies it
    });
    return finding;
}