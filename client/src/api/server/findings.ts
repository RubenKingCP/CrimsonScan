import "server-only";
import { serverFetch } from "@/api/server";
import type { CodeLine, Finding, FindingCodeResponse, FindingDetailsResponse, RepoSource } from "@/types/findings";
import { ApiError } from "../error";

/** A finding plus how its repo is read (null for website findings). */
export type FindingDetails = {
  readonly finding: Finding;
  readonly repoSource: RepoSource | null;
};

/**
 * Loads one finding of the logged-in user, on the server.
 * @param findingId - The id from the URL.
 * @returns The finding and its repo source, or null if it doesn't exist or isn't yours (404).
 * @throws {ApiError} On any other API error.
 * @example
 * const details = await getFindingDetails(id);
 * if (details === null) notFound();
 */
export async function getFindingDetails(findingId: string): Promise<FindingDetails | null> {
  // encodeURIComponent: the id comes from the URL, never paste it raw into a path.
  try {
    const { finding, repoSource } = await serverFetch<FindingDetailsResponse>(`/findings/${encodeURIComponent(findingId)}`);
    return { finding, repoSource: repoSource ?? null };
  } catch (err: unknown) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

/**
 * The lines of a PRIVATE repo finding, read by our API through the GitHub App.
 * serverFetch uses cache "no-store", so Next never keeps private code in its cache.
 * @param findingId - The finding's id.
 * @returns The numbered lines around the finding.
 * @throws {ApiError} 403 when GitHub access was removed, 404/413/502 when the file can't be shown.
 * @example
 * const lines = await getPrivateCodeLines(finding._id);
 */
export async function getPrivateCodeLines(findingId: string): Promise<readonly CodeLine[]> {
  const { lines } = await serverFetch<FindingCodeResponse>(`/findings/${encodeURIComponent(findingId)}/code`);
  return lines;
}
