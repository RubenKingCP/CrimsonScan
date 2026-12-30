import { apiFetch } from "./client";

/**
 * Forgets one GitHub App installation on CrimsonScan. The App stays installed on GitHub
 * until the user removes it there (the profile page links to that page).
 * @param installationId - The installation to forget.
 * @returns Resolves on 204.
 * @throws {ApiError} 400 for a bad id, 401 when logged out.
 * @example
 * await disconnectInstallation(12345678);
 */
export async function disconnectInstallation(installationId: number): Promise<void> {
  await apiFetch<undefined>(`/github-app/installations/${encodeURIComponent(String(installationId))}`, {
    method: "DELETE",
  });
}
