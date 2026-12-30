// GitHub App helpers: read PRIVATE repos with a short-lived, read-only token.
// Nothing here stores a token. Every token lives only for the request or scan that needs it.
import { createSign, type KeyObject } from "node:crypto";
import * as z from "zod";
import { env, type GithubAppConfig } from "../config/env.js";

const API = "https://api.github.com";
const API_VERSION = "2022-11-28";

/** A GitHub answer that was not 2xx. `status` lets callers tell 404 (gone) from other failures. */
export class GithubApiError extends Error {
    readonly status: number;
    constructor(status: number, message: string) {
        super(message);
        this.name = "GithubApiError";
        this.status = status;
    }
}

/** An installation of our App, as we keep it on the user. */
export type GithubInstallation = {
    readonly installationId: number;
    readonly accountLogin: string;
    readonly accountType: "User" | "Organization";
};

/** A repository the user gave the App, as the repo picker shows it. */
export type InstallationRepo = {
    readonly owner: string;
    readonly name: string;
    readonly private: boolean;
    readonly defaultBranch: string;
};

// Only the fields we use from each GitHub response. Zod drops the rest.
const tokenExchangeSchema = z.union([
    z.object({ access_token: z.string().min(1) }),
    z.object({ error: z.string(), error_description: z.string().optional() }),
]);
const userSchema = z.object({ id: z.number() });
const installationsSchema = z.object({
    installations: z.array(z.object({
        id: z.number(),
        app_slug: z.string().optional(),
        account: z.object({ login: z.string(), type: z.string() }).nullable(),
    })),
});
const installationTokenSchema = z.object({ token: z.string().min(1), expires_at: z.string() });
const reposSchema = z.object({
    repositories: z.array(z.object({
        name: z.string(),
        owner: z.object({ login: z.string() }),
        private: z.boolean(),
        default_branch: z.string(),
    })),
});

/** The App settings, or an error when the four GITHUB_APP_* variables are not set. */
function requireApp(): GithubAppConfig {
    if (!env.githubApp) throw new Error("GitHub App is not configured (GITHUB_APP_* in server/.env)");
    return env.githubApp;
}

/** base64url without padding, as JWT needs. */
function base64url(input: string | Buffer): string {
    return Buffer.from(input).toString("base64url");
}

/**
 * Signs the short JWT that proves a request comes from our App (RS256).
 * iat is 60 s in the past for clock drift; exp is 9 min ahead (GitHub allows at most 10).
 *
 * @param clientId - The App's client ID, used as the issuer.
 * @param privateKey - The App's RSA private key.
 * @param nowSeconds - Current Unix time in seconds (a parameter so tests can fix it).
 * @returns The signed JWT, `header.payload.signature`.
 * @example
 * const jwt = createAppJwt("Iv23li...", key, Math.floor(Date.now() / 1000));
 */
export function createAppJwt(clientId: string, privateKey: KeyObject, nowSeconds: number): string {
    const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const payload = base64url(JSON.stringify({ iat: nowSeconds - 60, exp: nowSeconds + 9 * 60, iss: clientId }));
    const signature = createSign("RSA-SHA256").update(`${header}.${payload}`).sign(privateKey);
    return `${header}.${payload}.${base64url(signature)}`;
}

/** Calls the GitHub REST API and returns the parsed JSON, or throws GithubApiError. */
async function githubJson<T>(path: string, auth: string, schema: z.ZodType<T>, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${API}${path}`, {
        ...init,
        headers: {
            Authorization: auth,
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": API_VERSION,
            ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        redirect: "error", // the API never needs to send us elsewhere
    });
    if (!res.ok) {
        throw new GithubApiError(res.status, `GitHub ${init.method ?? "GET"} ${path} HTTP ${res.status}`);
    }
    return schema.parse(await res.json());
}

/**
 * Builds the GitHub authorize URL for the App's OAuth flow (state + PKCE S256).
 * No scope: a GitHub App user token can only do what the App's permissions allow.
 *
 * @param state - Random value kept in the session (CSRF).
 * @param codeChallenge - PKCE challenge from beginOAuth.
 * @returns The URL to redirect the browser to.
 * @example
 * res.redirect(buildAppAuthorizeUrl(state, codeChallenge));
 */
export function buildAppAuthorizeUrl(state: string, codeChallenge: string): string {
    const app = requireApp();
    const params = new URLSearchParams({
        client_id: app.clientId,
        redirect_uri: app.redirectUri,
        state,
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
        allow_signup: "false",
    });
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
}

/**
 * Builds the page where the user installs the App and picks which repos it may read.
 *
 * @returns The GitHub install URL of our App.
 * @example
 * res.redirect(buildInstallUrl()); // https://github.com/apps/crimsonscan/installations/new
 */
export function buildInstallUrl(): string {
    return `https://github.com/apps/${requireApp().slug}/installations/new`;
}

/**
 * Exchanges the OAuth code for a user access token of the App.
 *
 * @param code - The `code` from the callback.
 * @param codeVerifier - The PKCE verifier from the session.
 * @returns The user access token. Use it at once, then revoke it.
 * @throws If GitHub refuses the code (wrong verifier, expired, reused).
 * @example
 * const userToken = await exchangeAppCode(code, codeVerifier);
 */
export async function exchangeAppCode(code: string, codeVerifier: string): Promise<string> {
    const app = requireApp();
    const res = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
            client_id: app.clientId,
            client_secret: app.clientSecret,
            code,
            redirect_uri: app.redirectUri,
            code_verifier: codeVerifier,
        }),
    });
    if (!res.ok) throw new GithubApiError(res.status, `App token exchange HTTP ${res.status}`);

    // GitHub answers 200 even when it refuses, so look at the body
    const data = tokenExchangeSchema.parse(await res.json());
    if ("error" in data) throw new Error(`App token exchange failed: ${data.error}`);
    return data.access_token;
}

/**
 * Returns the GitHub user id behind a user access token.
 *
 * @param userToken - A user access token of the App.
 * @returns The numeric GitHub id, as a string (same format as User.githubId).
 * @example
 * const ghId = await getAppUserId(userToken); // "105710011"
 */
export async function getAppUserId(userToken: string): Promise<string> {
    const user = await githubJson("/user", `Bearer ${userToken}`, userSchema);
    return String(user.id);
}

/**
 * Lists the installations of OUR App that this GitHub user can access.
 * This is the ownership check: GitHub answers it from the user's own token, so a
 * spoofed installation_id in a URL can never end up here.
 *
 * @param userToken - A user access token of the App.
 * @returns The installations, each with the account that installed it.
 * @example
 * const installations = await listUserInstallations(userToken);
 */
export async function listUserInstallations(userToken: string): Promise<readonly GithubInstallation[]> {
    const data = await githubJson("/user/installations?per_page=100", `Bearer ${userToken}`, installationsSchema);
    return toInstallations(data.installations, requireApp().slug);
}

/**
 * Keeps only installations of our App whose account type we know.
 * Exported for tests: the rest of this file needs the network.
 *
 * @param raw - `installations` from GET /user/installations.
 * @param appSlug - Our App's slug; others are dropped.
 * @returns The installations in the shape we store.
 * @example
 * toInstallations([{ id: 1, app_slug: "crimsonscan", account: { login: "me", type: "User" } }], "crimsonscan");
 */
export function toInstallations(
    raw: z.infer<typeof installationsSchema>["installations"],
    appSlug: string,
): readonly GithubInstallation[] {
    const result: GithubInstallation[] = [];
    for (const item of raw) {
        if (item.app_slug !== undefined && item.app_slug !== appSlug) continue;
        if (item.account === null) continue;
        const type = item.account.type;
        if (type !== "User" && type !== "Organization") continue;
        result.push({ installationId: item.id, accountLogin: item.account.login, accountType: type });
    }
    return result;
}

/**
 * Revokes a user access token we no longer need. Best effort: a failure is only logged.
 *
 * @param userToken - The token from exchangeAppCode.
 * @example
 * await revokeUserToken(userToken);
 */
export async function revokeUserToken(userToken: string): Promise<void> {
    const app = requireApp();
    const basic = Buffer.from(`${app.clientId}:${app.clientSecret}`).toString("base64");
    try {
        const res = await fetch(`${API}/applications/${app.clientId}/token`, {
            method: "DELETE",
            headers: {
                Authorization: `Basic ${basic}`,
                Accept: "application/vnd.github+json",
                "X-GitHub-Api-Version": API_VERSION,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ access_token: userToken }),
        });
        if (!res.ok && res.status !== 404) console.error(`Revoking App user token: HTTP ${res.status}`);
    } catch (error) {
        console.error("Revoking App user token failed:", error);
    }
}

/**
 * Creates an installation access token: read-only contents, valid 1 hour, never stored.
 * With `repo`, the token is limited to that one repository, and GitHub answers 422
 * when the installation was not given that repository.
 *
 * @param installationId - One of the user's stored installations.
 * @param repo - Optional repository name (without owner) to limit the token to.
 * @returns The token and when it expires.
 * @throws GithubApiError 404 when the App was uninstalled, 422 when the repo is not included.
 * @example
 * const { token } = await createInstallationToken(123, "my-private-repo");
 */
export async function createInstallationToken(
    installationId: number,
    repo?: string,
): Promise<{ readonly token: string; readonly expiresAt: Date }> {
    const app = requireApp();
    const jwt = createAppJwt(app.clientId, app.privateKey, Math.floor(Date.now() / 1000));
    const body = {
        permissions: { contents: "read", metadata: "read" },
        ...(repo !== undefined ? { repositories: [repo] } : {}),
    } as const;
    const data = await githubJson(
        `/app/installations/${installationId}/access_tokens`,
        `Bearer ${jwt}`,
        installationTokenSchema,
        { method: "POST", body: JSON.stringify(body) },
    );
    return { token: data.token, expiresAt: new Date(data.expires_at) };
}

/**
 * Lists the repositories an installation may read (first 100, enough for a course project).
 *
 * @param installationToken - A token from createInstallationToken without `repo`.
 * @returns The repositories for the picker.
 * @example
 * const repos = await listInstallationRepos(token);
 */
export async function listInstallationRepos(installationToken: string): Promise<readonly InstallationRepo[]> {
    const data = await githubJson("/installation/repositories?per_page=100", `Bearer ${installationToken}`, reposSchema);
    return data.repositories.map((r): InstallationRepo => ({
        owner: r.owner.login,
        name: r.name,
        private: r.private,
        defaultBranch: r.default_branch,
    }));
}

/**
 * Finds the user's installation that covers repositories of `owner`.
 * GitHub logins are case-insensitive, so the match is too.
 *
 * @param installations - The user's stored installations.
 * @param owner - Repository owner from the scan request.
 * @returns The installation, or undefined when the user never connected that account.
 * @example
 * findInstallationForOwner([{ installationId: 1, accountLogin: "RubenKingCP", accountType: "User" }], "rubenkingcp"); // -> installation 1
 */
export function findInstallationForOwner(
    installations: readonly GithubInstallation[],
    owner: string,
): GithubInstallation | undefined {
    const wanted = owner.toLowerCase();
    return installations.find((i: GithubInstallation): boolean => i.accountLogin.toLowerCase() === wanted);
}

/**
 * Reads one file of a private repo at a fixed commit, for the code lines in the UI.
 * Each path segment is encoded, so "../" or "?" in a stored path can't change the URL.
 *
 * @param token - Installation token limited to this repo.
 * @param owner - Repository owner.
 * @param repo - Repository name.
 * @param sha - Commit the finding was found in.
 * @param path - File path inside the repo, as Semgrep reported it.
 * @returns The file's text.
 * @example
 * const text = await fetchFileAtCommit(token, "me", "app", "3f2a...", "src/db.js");
 */
export async function fetchFileAtCommit(
    token: string,
    owner: string,
    repo: string,
    sha: string,
    path: string,
): Promise<string> {
    const segments = path.split("/").filter((s: string): boolean => s !== "" && s !== "." && s !== "..");
    const url = `${API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/`
        + `${segments.map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(sha)}`;
    const res = await fetch(url, {
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/vnd.github.raw+json",
            "X-GitHub-Api-Version": API_VERSION,
        },
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new GithubApiError(res.status, `GitHub file read HTTP ${res.status}`);
    if (Number(res.headers.get("content-length") ?? "0") > 1_000_000) {
        throw new GithubApiError(413, "GitHub file is over 1 MB");
    }
    return res.text();
}

/** Why a private repo can't be read: shown to the user as a 403/404/502. */
export type RepoAccessError = "not_connected" | "not_shared" | "uninstalled" | "github_down";

/**
 * Gets a 1-hour, read-only token for ONE private repo of this user.
 * Call it right before the download (in the scan runner), never earlier, and don't save the token.
 *
 * Checks, in order: the user connected the repo's owner (installation stored on the user by
 * the OAuth ownership check), the App still exists there, and the repo is one they shared.
 *
 * @param installations - The user's stored installations.
 * @param owner - Repository owner.
 * @param repo - Repository name.
 * @returns `{ ok: true, token }` or `{ ok: false, error }`.
 * @example
 * const access = await getRepoToken(user.githubInstallations, "me", "private-app");
 * if (!access.ok) return res.status(403).json({ error: access.error });
 */
export async function getRepoToken(
    installations: readonly GithubInstallation[],
    owner: string,
    repo: string,
): Promise<{ readonly ok: true; readonly token: string } | { readonly ok: false; readonly error: RepoAccessError }> {
    const installation = findInstallationForOwner(installations, owner);
    if (!installation) return { ok: false, error: "not_connected" };
    try {
        const { token } = await createInstallationToken(installation.installationId, repo);
        return { ok: true, token };
    } catch (error) {
        if (error instanceof GithubApiError) {
            if (error.status === 404) return { ok: false, error: "uninstalled" };
            if (error.status === 422) return { ok: false, error: "not_shared" };
        }
        console.error("Creating installation token failed:", error);
        return { ok: false, error: "github_down" };
    }
}
