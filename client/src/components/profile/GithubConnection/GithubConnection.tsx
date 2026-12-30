// Server component: which GitHub accounts the user connected through the CrimsonScan
// GitHub App, and which private repos they shared. Buttons are plain links to our API,
// because the connect flow is a chain of full-page redirects (GitHub -> API -> back here).
import "server-only";
import type { ReactElement } from "react";
import { serverFetch } from "@/api/server";
import { API_URL } from "@/api/client";
import DisconnectInstallation from "@/components/profile/DisconnectInstallation";
import type { GithubAppReposResponse, GithubConnectResult, GithubInstallation } from "@/types/githubApp";
import styles from "./GithubConnection.module.css";

type GithubConnectionProps = {
  /** ?github=... after the connect flow, already checked against GITHUB_CONNECT_RESULTS. */
  readonly result: GithubConnectResult | null;
};

/** One line of feedback per outcome. `satisfies` fails the build if an outcome has no text. */
const RESULT_TEXT = {
  connected: "GitHub connected. You can now scan the repositories you shared.",
  none: "No CrimsonScan installation was found on your GitHub account. Install the app first.",
  cancelled: "GitHub connection cancelled.",
  failed: "Could not connect GitHub. Please try again.",
  off: "Private repository scans are not enabled on this server.",
} as const satisfies Record<GithubConnectResult, string>;

/** Where the user removes the App itself on GitHub (we can only forget it on our side). */
function githubSettingsUrl(installation: GithubInstallation): string {
  const id: string = encodeURIComponent(String(installation.installationId));
  return installation.accountType === "Organization"
    ? `https://github.com/organizations/${encodeURIComponent(installation.accountLogin)}/settings/installations/${id}`
    : `https://github.com/settings/installations/${id}`;
}

/** Loads the connection; null when the API can't reach GitHub right now. */
async function loadConnection(): Promise<GithubAppReposResponse | null> {
  try {
    return await serverFetch<GithubAppReposResponse>("/github-app/repos");
  } catch {
    return null;
  }
}

/** "Private repositories" card on the profile page. */
export default async function GithubConnection({ result }: GithubConnectionProps): Promise<ReactElement | null> {
  const data: GithubAppReposResponse | null = await loadConnection();
  if (data !== null && !data.enabled) return null; // feature off on this server: no card at all

  const installations: readonly GithubInstallation[] = data?.installations ?? [];

  return (
    <section className={styles.card} aria-labelledby="github-app-heading">
      <h2 id="github-app-heading" className={styles.h2}>Private repositories</h2>
      <p className={styles.text}>
        Install the CrimsonScan GitHub App to let code scans read private repositories. You choose which
        repositories it can see. It can only read code, never change it, and the code is deleted after each scan.
      </p>

      {result !== null && (
        <p role="status" className={result === "connected" ? styles.ok : styles.warn}>
          {RESULT_TEXT[result]}
        </p>
      )}
      {data === null && <p role="status" className={styles.warn}>Could not reach GitHub. Try again later.</p>}

      {installations.length > 0 && (
        <ul className={styles.list}>
          {installations.map((installation: GithubInstallation) => {
            const repos = (data?.repos ?? []).filter(
              (r) => r.owner.toLowerCase() === installation.accountLogin.toLowerCase(),
            );
            return (
              <li key={installation.installationId} className={styles.item}>
                <div className={styles.itemHead}>
                  <strong>{installation.accountLogin}</strong>
                  <span className={styles.muted}>
                    {repos.length} {repos.length === 1 ? "repository" : "repositories"}
                  </span>
                  <a className={styles.link} href={githubSettingsUrl(installation)} target="_blank" rel="noopener noreferrer">
                    Change on GitHub ↗
                  </a>
                  <DisconnectInstallation
                    installationId={installation.installationId}
                    accountLogin={installation.accountLogin}
                  />
                </div>
                {repos.length > 0 && (
                  <ul className={styles.repos}>
                    {repos.map((r) => (
                      <li key={`${r.owner}/${r.name}`}>
                        <code>{`https://github.com/${r.owner}/${r.name}`}</code>
                        {r.private && <span className={styles.badge}>private</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className={styles.actions}>
        {/* Full-page links on purpose: GitHub's pages can't load inside fetch() */}
        <a href={`${API_URL}/github-app/install`} className={styles.button}>
          {installations.length > 0 ? "Add another account or repository" : "Connect GitHub"}
        </a>
        <a href={`${API_URL}/github-app/connect`} className={styles.secondary}>
          Already installed? Check access
        </a>
      </div>
    </section>
  );
}
