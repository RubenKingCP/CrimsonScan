import { env } from "../config/env.js";
import { User, type UserDoc } from "../model/User.js";
import { googleTokenResponseSchema } from "../schemas/oauth.js";
import { OAuth2Client, type TokenPayload } from "google-auth-library";
import { takeOverUnverifiedAccount } from "./oauth.js";


// Create common client
const authClient = new OAuth2Client(env.GOOGLE_CLIENT_ID);

//Google claim interface foe the fields we need
export interface GoogleClaims {
    readonly sub: string;
    readonly email: string;
    readonly name?: string | undefined;
}


/**
 * Exchanges an OAuth 2.0 authorization code for a Google id_token.
 * 
 * This function completes the Authorization Code flow by verifying the code verifier
 * (using PKCE) against Google's OAuth2 server and returns the resulting id_token.
 * It handles HTTP timeouts, network errors, and validation of the response payload.
 * 
 * @param {string} code - The authorization code received via the OAuth redirect callback.
 * @param {string} codeVerifier - The PKCE code verifier used to authenticate this request.
 * @returns {Promise<string>} A promise that resolves with the id_token string upon success.
 * @throws {Error} Throws an error if:
 *  - The fetch request times out (default 10s).
 *  - The HTTP status code is not OK (2xx).
 *  - The response JSON has no 'id_token'.
 */
export async function exchangeCodeForToken(code: string, codeVerifier: string): Promise<string> {
    // Get the id_token from Google
    const res = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
        },
        body: new URLSearchParams({
            client_id: env.GOOGLE_CLIENT_ID,
            client_secret: env.GOOGLE_CLIENT_SECRET,
            code,
            code_verifier: codeVerifier,
            grant_type: "authorization_code",
            redirect_uri: env.GOOGLE_REDIRECT_URI,
        }),
        signal: AbortSignal.timeout(10_000),
    });

    // Test if the HTTP request itself failed (e.g. 500, 404, etc.)
    if (!res.ok) {
        throw new Error(`Token exchange HTTP ${res.status}`);
    }

    // Validate the response shape
    const data: unknown = await res.json();
    const parsedData = googleTokenResponseSchema.safeParse(data);
    if (!parsedData.success) {
        throw new Error(`Token exchange returned an unexpected response!`);
    }


    return parsedData.data.id_token; 
}

export async function verifyGoogleIdToken(idToken: string): Promise<GoogleClaims> {
    // Initialize the OAuth2Client with the configured client ID from the environment.
    // Note: In many serverless environments, you may need to import this library.
    
    // Create ticker for auth client verification
    const ticket = await authClient.verifyIdToken({
        idToken,
        audience: env.GOOGLE_CLIENT_ID
    });

    // Check for if payload exists
    const payload: TokenPayload | undefined = ticket.getPayload();
    if (!payload) {
        throw new Error("Token has no payload");
    }

    // Check if the fields we want exist
    if (!payload.email || !payload.sub) {
        throw new Error("Missing credentials couldn't sign in with google");
    }

    if (!payload.email_verified) {
        throw new Error("No verified email in token");
    }

    // Rertunr the types we want
    return {
        email: payload.email,
        sub: payload.sub,
        name: payload.name
    }
}

/**
 * Finds the user for a verified Google identity, linking or creating one if needed.
 *
 * @param claims - Verified claims from the Google id_token.
 * @returns The matching, linked or newly created user document.
 * @throws If the email is already linked to a different Google account.
 */
export async function findOrCreateGoogleUser(claims: GoogleClaims): Promise<UserDoc> {
  // 1. Returning Google user: the stable key is the Google subject id.
  const byGoogleId = await User.findOne({ googleId: claims.sub });
  if (byGoogleId) {
    return byGoogleId;
  }

  // 2. Existing account with the same email: link the Google identity to it.
  const byEmail = await User.findOne({ email: claims.email });
  if (byEmail) {
    if (byEmail.googleId) {
      throw new Error("Email already linked to a different Google account");
    }
    if (!byEmail.emailVerified) {
      takeOverUnverifiedAccount(byEmail);
    }
    byEmail.googleId = claims.sub;
    await byEmail.save();
    return byEmail;
  }

  // 3. New user. There is no password: login happens only through Google.
  try {
    return await User.create({
      googleId: claims.sub,
      email: claims.email,
      name: claims.name ?? claims.email.split("@")[0] ?? claims.email,
      emailVerified: true,
    });
  } catch (error: unknown) {
    // Two parallel logins can both reach create(); the unique index rejects the second.
    if (isDuplicateKeyError(error)) {
      const existing = await User.findOne({ googleId: claims.sub });
      if (existing) {
        return existing;
      }
    }
    throw error;
  }
}

/** True for MongoDB duplicate key errors (E11000). */
function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}