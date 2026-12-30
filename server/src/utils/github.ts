import { env } from "../config/env.js";
import { User } from "../model/User.js";
import { takeOverUnverifiedAccount } from "./oauth.js";
import { githubTokenResponseSchema } from "../schemas/oauth.js";

// Only the fields we actually use from GitHub's /user response
export type GithubUser = {
  id: number;
  login: string;
  name: string | null;      
  avatar_url: string;
};

// Only the fields we actually use from GitHub's /user/emails response
const API_HEADERS = (token: string) => ({
  Authorization: `Bearer ${token}`,
  Accept: "application/vnd.github+json",
});

/**
 * Builds the GitHub authorization URL that the browser is redirected to.
 *
 * Sends the `state` (CSRF protection) and the PKCE `code_challenge` (S256).
 * The matching code verifier stays in the server session.
 *
 * @param state - The random state from `beginOAuth`.
 * @param codeChallenge - The S256 challenge from `beginOAuth`.
 * @returns The full authorization URL.
 * @example
 * const flow = await beginOAuth(req, "github");
 * res.redirect(buildGithubAuthorizeUrl(flow.state, flow.codeChallenge));
 */
export function buildGithubAuthorizeUrl(state: string, codeChallenge: string): string {
  const url = new URL("https://github.com/login/oauth/authorize");
  url.search = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: env.GITHUB_REDIRECT_URI,
    scope: "user:email",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

/**
 * Exchanges the authorization code from the callback for a GitHub access token.
 *
 * Sends the PKCE `code_verifier`, so GitHub only accepts the code from the
 * server that started this login flow.
 *
 * @param code - The `code` query parameter of the callback.
 * @param codeVerifier - The PKCE verifier returned by `consumeOAuth`.
 * @returns The access token.
 * @throws If the request fails, times out or GitHub returns no token.
 * @example
 * const token = await exchangeCodeForToken(code, flow.codeVerifier);
 */
export async function exchangeCodeForToken(code: string, codeVerifier: string): Promise<string> {
  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      code_verifier: codeVerifier,
      redirect_uri: env.GITHUB_REDIRECT_URI,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  // The HTTP request itself failed (e.g. 500)
  if (!res.ok) {
    throw new Error(`Token exchange HTTP ${res.status}`);
  }

  // GitHub answers 200 even on failure (e.g. wrong verifier), so check the body
  const data: unknown = await res.json();
  const parsed = githubTokenResponseSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error("Token exchange returned no access token");
  }

  return parsed.data.access_token;
}

// Get the GitHub user info for the given access token
export async function getGithubUser(token: string): Promise<GithubUser> {
  // fetch https://api.github.com/user with API_HEADERS(token)
  const res = await fetch("https://api.github.com/user", { headers: API_HEADERS(token) });

  if (!res.ok) {
    throw new Error(`GitHub /user HTTP ${res.status}: ${await res.text()}`);
  }

  const user = await res.json();

  // Check that the user object has an id (and thus is valid)
  if (!user.id) {
    throw new Error("GitHub /user response missing id");
  }

  return user as GithubUser;
}


export async function getPrimaryVerifiedEmail(token: string): Promise<string> {
  // Get the user's emails from GitHub
  const res = await fetch("https://api.github.com/user/emails", { headers: API_HEADERS(token) });

  if (!res.ok) {
    throw new Error(`GitHub /user/emails HTTP ${res.status}: ${await res.text()}`);
  }

  const emails = await res.json();
  // Check that the emails array is valid
  if (!Array.isArray(emails)) {
    throw new Error("GitHub /user/emails response is not an array");
  }

  // Find the primary verified email
  const primaryVerifiedEmail = emails.find((email: any) => email.primary && email.verified);

  // If no primary verified email is found, throw an error
  if (!primaryVerifiedEmail) {
    throw new Error("No primary verified email found");
  }

  return primaryVerifiedEmail.email;
}

export async function findOrCreateGithubUser(ghUser: GithubUser, email: string) {
  const githubId = String(ghUser.id);

  // 1. Returning GitHub user
  const byGithub = await User.findOne({ githubId }).exec();
  if (byGithub) return byGithub;

  // 2. Existing email/password account: link it
  const byEmail = await User.findOne({ email }).exec();
  if (byEmail) {
    if (byEmail.githubId) {
      throw new Error("Email already linked to a different GitHub account");
    }
    byEmail.githubId = githubId;
    // GitHub proved they own this email, the original signup never did
    if (!byEmail.emailVerified) {
      takeOverUnverifiedAccount(byEmail);
    }
    await byEmail.save();
    return byEmail;
  }

  // 3. Brand-new user
  return User.create({
    name: ghUser.name || ghUser.login,
    email,
    githubId,
    avatarURL: ghUser.avatar_url,
    emailVerified: true,
  });
}