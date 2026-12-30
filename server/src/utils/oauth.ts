import { env } from "../config/env.js";
import { type Response as ExpressResponse, type Request } from "express";
import { createHash, randomBytes } from 'crypto';
import { saveSession } from "./session.js";
import type { UserDoc } from "../model/User.js";


// Small helper type so it knows what types of oauth we expecting
export type OAuthProvider = 'google' | 'github' | 'githubApp';

// Small helper so every failure looks the same to the user
export function oauthFail(res: ExpressResponse, reason: "oauth_failed" | "oauth_cancelled" | "oauth_rate_limited") {
    return res.redirect(`${env.CLIENT_URL}/login?error=${reason}`);
}


/**
 * Derives the PKCE code challenge from a code verifier (RFC 7636, method S256).
 *
 * Computes `BASE64URL(SHA256(verifier))` without padding. The challenge is sent
 * to the OAuth provider in the authorization request, while the verifier stays
 * in the server session until the token exchange.
 *
 * @param verifier - The random code verifier (43 to 128 URL-safe characters).
 * @returns The base64url-encoded SHA-256 digest of the verifier, without `=` padding.
 */
export function createCodeChallenge(verifier: string): string {
    // Create a SHA-256 hash of the verifier
    const hash = createHash('sha256');
    hash.update(verifier);
    const digest = hash.digest();

    // Encode the digest in base64
    const base64 = digest.toString('base64');

    // Convert the base64 string to base64url
    const base64url = base64
        .replace(/=/g, '')  // Remove padding '='
        .replace(/\+/g, '-') // Replace '+' with '-'
        .replace(/\//g, '_'); // Replace '/' with '_'

    return base64url;
}

/**
 * Starts an OAuth authorization flow for the given provider.
 *
 * Generates a random `state` and PKCE `codeVerifier` and stores both in the
 * session under the provider. The verifier never leaves the server: callers
 * only receive the `state` and the derived `codeChallenge` for the redirect URL.
 *
 * @param req - The request whose session stores the flow data.
 * @param provider - The OAuth provider the flow is started for.
 * @returns The `state` and `codeChallenge` to put in the authorization URL.
 * @throws If the session cannot be saved.
 */
export async function beginOAuth(req: Request, provider: OAuthProvider): Promise<{readonly state: string; readonly codeChallenge: string}> {
    // Create a random starte for use
    const state = randomBytes(32).toString("base64url");

    // Create a code verifeir for oauth use
    const codeVerifier = randomBytes(32).toString("base64url");

    // Save to tmp session oauth the state and the verifier
    req.session.oauth = {
        ...req.session.oauth, [provider]: { state, codeVerifier}
    };

    // Save the session
    await saveSession(req);

    return { state, codeChallenge: createCodeChallenge(codeVerifier)};
}

/**
 * Consumes a stored OAuth authorization code by verifying the state and returning the code verifier.
 * Entry OAuth is always deleted no matter pass or fail
 * 
 * @param req - The request object containing the session.
 * @param provider - The OAuth provider identifier.
 * @param state - The state provided during the OAuth authorization process.
 * @returns The PKCE codeVerifier if the state matches, otherwise null
 */
export function consumeOAuth(req: Request, provider: OAuthProvider, state: unknown): { readonly codeVerifier: string } | null {
    // Retrieve the OAuth entry for the specified provider from the session, if it exists
    const entry = req.session.oauth?.[provider];

    // Remove the OAuth entry from the session as it is a one-time use
    delete req.session.oauth?.[provider];

    // Check if the entry is empty or if the state is not a string (which is unexpected)
    if (!entry || typeof state !== "string") {
        return null;
    }

    // Compare the provided state with the state stored in the entry
    if (state !== entry.state) {
        return null;
    }

    // Return the code verifier from the entry if the states match
    return { codeVerifier: entry.codeVerifier };
}

/**
 * Hands an unverified account to the person the OAuth provider verified.
 *
 * Whoever signed up never proved they own the email, so they may be someone
 * else. This removes every way they could still sign in. The caller must save.
 *
 * @param user - An unverified user whose email the provider has just verified.
 */
export function takeOverUnverifiedAccount(user: UserDoc): void {
    user.set("passwordHash", undefined);
    user.set("verificationTokenHash", undefined);
    user.set("verificationTokenExpiryDate", undefined);
    user.set("resetTokenHash", undefined);
    user.set("resetTokenExpiryDate", undefined);
    user.sessionVersion += 1; // Invalidate all existing sessions
    user.emailVerified = true;
}
