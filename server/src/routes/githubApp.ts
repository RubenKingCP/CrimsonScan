// Connect a GitHub account through our GitHub App, so Semgrep can read PRIVATE repos.
//
// Flow:
// 1. GET /github-app/install   -> GitHub install page, the user picks which repos the App may read
// 2. GitHub sends the browser to the App's Setup URL = GET /github-app/setup
//    (its ?installation_id= is NOT trusted: anyone can type any number there)
// 3. /setup starts an OAuth flow (state + PKCE) -> GET /github-app/callback
// 4. /callback asks GitHub, with the user's own token, which installations of our App
//    this person can access, saves those ids on the user and revokes the token.
import { Router, type Request, type Response } from "express";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { requireVerified } from "../middleware/requireVerified.js";
import { githubAppLimiter } from "../middleware/rateLimit.js";
import { User } from "../model/User.js";
import { beginOAuth, consumeOAuth } from "../utils/oauth.js";
import { saveSession } from "../utils/session.js";
import {
    GithubApiError,
    buildAppAuthorizeUrl,
    buildInstallUrl,
    createInstallationToken,
    exchangeAppCode,
    getAppUserId,
    listInstallationRepos,
    listUserInstallations,
    revokeUserToken,
    type GithubInstallation,
    type InstallationRepo,
} from "../utils/githubApp.js";
import { installationIdParamSchema } from "../schemas/githubApp.js";

const githubAppRouter = Router();

type ConnectResult = "connected" | "none" | "cancelled" | "failed" | "off";

/** Sends the browser back to the profile page with the outcome in ?github=. */
function backToProfile(res: Response, result: ConnectResult): void {
    res.redirect(`${env.CLIENT_URL}/profile?github=${result}`);
}

/** Browser routes can't show JSON: a missing App or login becomes a redirect. */
function browserGuard(req: Request, res: Response): boolean {
    if (!env.githubApp) {
        backToProfile(res, "off");
        return false;
    }
    if (!req.session.userId) {
        res.redirect(`${env.CLIENT_URL}/login`);
        return false;
    }
    return true;
}

/** Starts the OAuth flow that proves which installations this person can access. */
async function startOAuth(req: Request, res: Response): Promise<void> {
    if (!browserGuard(req, res)) return;
    const { state, codeChallenge } = await beginOAuth(req, "githubApp");
    res.redirect(buildAppAuthorizeUrl(state, codeChallenge));
}

// 1. Install (or change which repos the App may read)
githubAppRouter.get("/install", githubAppLimiter, (req, res) => {
    if (!browserGuard(req, res)) return;
    res.redirect(buildInstallUrl());
});

// 2. Setup URL of the App. installation_id is ignored on purpose, see the top of this file
githubAppRouter.get("/setup", githubAppLimiter, async (req, res) => {
    await startOAuth(req, res);
});

// Already installed: re-check access without going through the install page
githubAppRouter.get("/connect", githubAppLimiter, async (req, res) => {
    await startOAuth(req, res);
});

// 3. OAuth callback: the ownership check
githubAppRouter.get("/callback", async (req, res) => {
    if (!browserGuard(req, res)) return;

    // One-time state: removed from the session whether it matches or not
    const flow = consumeOAuth(req, "githubApp", req.query.state);
    await saveSession(req);
    if (!flow) return backToProfile(res, "failed");

    if (req.query.error !== undefined) {
        return backToProfile(res, req.query.error === "access_denied" ? "cancelled" : "failed");
    }
    const code = req.query.code;
    if (typeof code !== "string" || code === "") return backToProfile(res, "failed");

    let userToken: string | undefined;
    try {
        userToken = await exchangeAppCode(code, flow.codeVerifier);
        const githubUserId = await getAppUserId(userToken);
        const installations = await listUserInstallations(userToken);

        // Replace, don't merge: an installation the person lost access to disappears too
        await User.updateOne(
            { _id: req.session.userId },
            { $set: { githubAppUserId: githubUserId, githubInstallations: installations } },
        ).exec();

        return backToProfile(res, installations.length > 0 ? "connected" : "none");
    } catch (error) {
        console.error("GitHub App connect failed:", error);
        return backToProfile(res, "failed");
    } finally {
        // We only needed the token for the check above
        if (userToken !== undefined) await revokeUserToken(userToken);
    }
});

/** Repos per installation, plus the installations GitHub says are gone (uninstalled). */
async function collectRepos(
    installations: readonly GithubInstallation[],
): Promise<{ readonly repos: readonly InstallationRepo[]; readonly gone: readonly number[] }> {
    const repos: InstallationRepo[] = [];
    const gone: number[] = [];
    for (const installation of installations) {
        try {
            const { token } = await createInstallationToken(installation.installationId);
            repos.push(...await listInstallationRepos(token));
        } catch (error) {
            if (error instanceof GithubApiError && error.status === 404) {
                gone.push(installation.installationId);
                continue;
            }
            throw error;
        }
    }
    return { repos, gone };
}

// Connected accounts and the private repos they gave us, for the profile page and the repo picker
githubAppRouter.get("/repos", requireVerified, async (req, res) => {
    if (!env.githubApp) return res.status(200).json({ enabled: false, installations: [], repos: [] });

    const user = await User.findById(req.session.userId).exec();
    if (!user) return res.status(401).json({ error: "Please log in." });

    const installations: readonly GithubInstallation[] = user.githubInstallations.map(
        (i): GithubInstallation => ({
            installationId: i.installationId,
            accountLogin: i.accountLogin,
            accountType: i.accountType,
        }),
    );

    try {
        const { repos, gone } = await collectRepos(installations);
        if (gone.length > 0) {
            // Uninstalled on GitHub: forget it here too
            await User.updateOne(
                { _id: user._id },
                { $pull: { githubInstallations: { installationId: { $in: gone } } } },
            ).exec();
        }
        return res.status(200).json({
            enabled: true,
            installations: installations.filter((i) => !gone.includes(i.installationId)),
            repos,
        });
    } catch (error) {
        console.error("Listing GitHub App repos failed:", error);
        return res.status(502).json({ error: "Could not reach GitHub. Try again later." });
    }
});

// Forget an installation here. Uninstalling the App itself happens on GitHub (link in the UI)
githubAppRouter.delete("/installations/:installationId", requireVerified, async (req, res) => {
    const parsed = installationIdParamSchema.safeParse(req.params);
    if (!parsed.success) return res.status(400).json({ error: "Invalid installation id." });

    const userId = req.session.userId;
    if (!userId || !mongoose.isValidObjectId(userId)) return res.status(401).json({ error: "Please log in." });

    await User.updateOne(
        { _id: userId },
        { $pull: { githubInstallations: { installationId: parsed.data.installationId } } },
    ).exec();
    return res.status(204).end();
});

export default githubAppRouter;
