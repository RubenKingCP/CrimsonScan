import { User } from "../model/User.js";
import { getRepoToken, type GithubInstallation, type RepoAccessError } from "./githubApp.js";

/** Messages for the UI, one per reason. None of them says whether a repo exists. */
export const REPO_ACCESS_MESSAGES = {
    not_connected: "Connect GitHub on your profile page to scan this private repository.",
    not_shared: "This repository is not one you shared with CrimsonScan. Add it in the GitHub App settings.",
    uninstalled: "The CrimsonScan GitHub App was removed from this account. Connect GitHub again.",
    github_down: "Could not reach GitHub. Try again in a minute.",
} as const satisfies Record<RepoAccessError, string>;

/**
 * The stored installations of one user, in the plain shape githubApp.ts expects.
 *
 * @param userId - The CrimsonScan user id.
 * @returns The installations, or an empty list for an unknown user.
 * @example
 * const installations = await loadInstallations(req.session.userId);
 */
export async function loadInstallations(userId: string): Promise<readonly GithubInstallation[]> {
    const user = await User.findById(userId, { githubInstallations: 1 }).lean().exec();
    if (!user) return [];
    return user.githubInstallations.map((i): GithubInstallation => ({
        installationId: i.installationId,
        accountLogin: i.accountLogin,
        accountType: i.accountType,
    }));
}

/**
 * A fresh, one-repo, read-only token for a private repo of THIS user.
 * Loads the installations from the database each time, so a disconnect takes effect at once.
 *
 * @param userId - The owner of the scan or finding.
 * @param owner - Repository owner.
 * @param repo - Repository name.
 * @returns `{ ok: true, token }` or `{ ok: false, error }`.
 * @example
 * const access = await getUserRepoToken(scan.userId.toString(), "me", "app");
 */
export async function getUserRepoToken(
    userId: string,
    owner: string,
    repo: string,
): ReturnType<typeof getRepoToken> {
    return getRepoToken(await loadInstallations(userId), owner, repo);
}
