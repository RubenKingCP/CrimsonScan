/** An account (user or organization) where the user installed the CrimsonScan GitHub App. */
export type GithubInstallation = {
  readonly installationId: number;
  readonly accountLogin: string;
  readonly accountType: "User" | "Organization";
};

/** A repository the user shared with the App. */
export type InstallationRepo = {
  readonly owner: string;
  readonly name: string;
  readonly private: boolean;
  readonly defaultBranch: string;
};

/** GET /github-app/repos response. `enabled` is false when the server has no App configured. */
export type GithubAppReposResponse = {
  readonly enabled: boolean;
  readonly installations: readonly GithubInstallation[];
  readonly repos: readonly InstallationRepo[];
};

/** Outcomes the API puts in /profile?github=... after the connect flow. */
export const GITHUB_CONNECT_RESULTS = ["connected", "none", "cancelled", "failed", "off"] as const;

/** "connected" | "none" | "cancelled" | "failed" | "off" */
export type GithubConnectResult = (typeof GITHUB_CONNECT_RESULTS)[number];
