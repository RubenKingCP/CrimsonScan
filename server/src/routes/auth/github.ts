import { Router } from "express";
import { env } from "../../config/env.js";
import { exchangeCodeForToken, findOrCreateGithubUser, getGithubUser, getPrimaryVerifiedEmail } from "../../utils/github.js";
import { saveSession, regenerateSession } from "../../utils/session.js";
import { beginOAuth, consumeOAuth, oauthFail } from "../../utils/oauth.js";
import { githubLimiter } from "../../middleware/rateLimit.js";

const githubRouter = Router();



// Github OAuth authentication route
githubRouter.get("/github", githubLimiter, async (req, res) => {
    // Create state (CSRF) and PKCE challenge, both stored in the session
    let flow: Awaited<ReturnType<typeof beginOAuth>>;
    try {
        flow = await beginOAuth(req, "github");
    } catch (err) {
        // The session could not be saved, so the callback could never succeed
        console.error("GitHub OAuth could not start:", err);
        return oauthFail(res, "oauth_failed");
    }

    // Redirect to GitHub's consent page
    const url = new URL("https://github.com/login/oauth/authorize");
    url.search = new URLSearchParams({
        client_id: env.GITHUB_CLIENT_ID,
        redirect_uri: env.GITHUB_REDIRECT_URI,
        scope: "user:email",
        state: flow.state,
        code_challenge: flow.codeChallenge,
        code_challenge_method: "S256",
    }).toString();

    return res.redirect(url.toString());
});

// Github OAuth callback route
githubRouter.get("/github/callback", async (req, res) => {
    const { code, state, error } = req.query;

    // Check the state first; this also removes it from the session (one-time use)
    const flow = consumeOAuth(req, "github", state);
    if (!flow) {
        console.error("GitHub OAuth callback state mismatch or missing");
        return oauthFail(res, "oauth_failed");
    }

    // GitHub sends ?error=access_denied when the user cancels
    if (error) {
        console.error("GitHub OAuth callback error:", error);
        return oauthFail(res, error === "access_denied" ? "oauth_cancelled" : "oauth_failed");
    }

    // Code checks
    if (!code || typeof code !== "string") {
        console.error("GitHub OAuth callback missing code");
        return oauthFail(res, "oauth_failed");
    }

    try {
        const token = await exchangeCodeForToken(code, flow.codeVerifier);
        const ghUser = await getGithubUser(token);
        const email = await getPrimaryVerifiedEmail(token);

        const user = await findOrCreateGithubUser(ghUser, email);

        await regenerateSession(req);
        req.session.userId = user.id;
        req.session.sessionVersion = user.sessionVersion;
        user.lastLoginAt = new Date();
        await user.save();

        // Save session
        await saveSession(req);

        return res.redirect(`${env.CLIENT_URL}/dashboard`);
    } catch (err) {
        console.error("GitHub OAuth failed:", err);
        return oauthFail(res, "oauth_failed");
    }


});

export default githubRouter;