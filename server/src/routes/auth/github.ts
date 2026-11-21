import { Router, type Response as ExpressResponse } from "express";
import { env } from "../../config/env.js";
import { createToken } from "../../utils/token.js";
import { exchangeCodeForToken, findOrCreateGithubUser, getGithubUser, getPrimaryVerifiedEmail } from "../../utils/github.js";
import { saveSession, regenerateSession } from "../../utils/session.js";


const githubRouter = Router();

// Small helper so every failure looks the same to the user
function oauthFail(res: ExpressResponse, reason: "oauth_failed" | "oauth_cancelled") {
    return res.redirect(`${env.CLIENT_URL}/login?error=${reason}`);
}


// Github OAuth authentication route
githubRouter.get("/github", async (req, res) => {
    // Create state token for CSRF protection
    const { token } = createToken();

    // Store the state token in the session
    req.session.stateToken = token;

    // Save session to ensure the state token is stored before redirecting
    await saveSession(req);

    // Redirect to GitHub OAuth with state token
    res.redirect(`https://github.com/login/oauth/authorize?client_id=${env.GITHUB_CLIENT_ID}&redirect_uri=${env.GITHUB_REDIRECT_URI}&state=${token}&scope=user:email`);
});

// Github OAuth callback route
githubRouter.get("/github/callback", async (req, res) => {
    const { code, state } = req.query;

    // Check if state token matches the one stored in the session or if it is undefined
    if (state !== req.session.stateToken || !state || typeof state !== "string") {
        console.error("GitHub OAuth callback state mismatch or missing:", { state, sessionState: req.session.stateToken });
        return oauthFail(res, "oauth_failed");
    }

    // Remove the state token from the session after validation
    delete req.session.stateToken;

    // Check for the ?error query parameter in the callback URL
    if (req.query.error) {
        console.error("GitHub OAuth callback error:", req.query.error);
        return oauthFail(res, req.query.error === "access_denied" ? "oauth_cancelled" : "oauth_failed");
    }

    // Code checks
    if (!code || typeof code !== "string") {
        console.error("GitHub OAuth callback missing code or state:", { code, state });
        return oauthFail(res, "oauth_failed");
    }

    try {
        const token = await exchangeCodeForToken(code);
        const ghUser = await getGithubUser(token);
        const email = await getPrimaryVerifiedEmail(token);

        console.log("GitHub user:", ghUser.id, ghUser.login, email);

        const user = await findOrCreateGithubUser(ghUser, email);

        await regenerateSession(req);
        req.session.userId = user.id;
        req.session.sessionVersion = user.sessionVersion;
        user.lastLoginAt = new Date();
        await user.save();

        // Save session
        await saveSession(req);

        return res.redirect(`${env.CLIENT_URL}/dashboard`);
    } catch (error) {
        console.error("GitHub OAuth failed:", error);
        return oauthFail(res, "oauth_failed");
    }


});

export default githubRouter;