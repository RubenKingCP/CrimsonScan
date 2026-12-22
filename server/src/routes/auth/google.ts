import { Router } from "express";
import { env } from "../../config/env.js";
import { beginOAuth, consumeOAuth, oauthFail } from "../../utils/oauth.js";
import { exchangeCodeForToken, findOrCreateGoogleUser, verifyGoogleIdToken } from "../../utils/google.js";
import { regenerateSession, saveSession } from "../../utils/session.js";
import { googleLimiter } from "../../middleware/rateLimit.js";

const googleRouter = Router();

// Google OAuth authentication route
googleRouter.get("/google", googleLimiter, async (req, res) => {
    // Create state (CSRF) and PKCE challenge, both stored in the session
    let flow: Awaited<ReturnType<typeof beginOAuth>>;
    try {
        flow = await beginOAuth(req, "google");
    } catch (err) {
        // The session could not be saved, so the callback could never succeed
        console.error("Google OAuth could not start:", err);
        return oauthFail(res, "oauth_failed");
    }

    // Redirect to Google's consent page
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        redirect_uri: env.GOOGLE_REDIRECT_URI,
        response_type: "code",
        scope: "openid email profile",
        state: flow.state,
        code_challenge: flow.codeChallenge,
        code_challenge_method: "S256",
    }).toString();

    return res.redirect(url.toString());
});

// Google OAuth callback route
googleRouter.get("/google/callback", async (req, res) => {
    const { code, state, error } = req.query;

    // Check the state first; this also removes it from the session (one-time use)
    const flow = consumeOAuth(req, "google", state);
    if (!flow) {
        console.error("Google OAuth callback state mismatch or missing");
        return oauthFail(res, "oauth_failed");
    }

    // Google sends ?error=access_denied when the user cancels
    if (error) {
        console.error("Google OAuth callback error:", error);
        return oauthFail(res, error === "access_denied" ? "oauth_cancelled" : "oauth_failed");
    }

    // Code checks
    if (!code || typeof code !== "string") {
        console.error("Google OAuth callback missing code");
        return oauthFail(res, "oauth_failed");
    }

    try {
        const idToken = await exchangeCodeForToken(code, flow.codeVerifier);
        const claims = await verifyGoogleIdToken(idToken);
        const user = await findOrCreateGoogleUser(claims);

        // New session id after login (prevents session fixation)
        await regenerateSession(req);
        req.session.userId = user.id;
        req.session.sessionVersion = user.sessionVersion;
        user.lastLoginAt = new Date();
        await user.save();

        // Save session before redirecting
        await saveSession(req);

        return res.redirect(`${env.CLIENT_URL}/dashboard`);
    } catch (err) {
        console.error("Google OAuth failed:", err);
        return oauthFail(res, "oauth_failed");
    }
});

export default googleRouter;
