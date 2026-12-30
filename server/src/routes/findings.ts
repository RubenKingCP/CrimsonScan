import { Router } from "express";
import { requireVerified } from "../middleware/requireVerified.js";
import { Scan } from "../model/Scan.js";
import mongoose from "mongoose";
import { Finding } from "../model/Finding.js";
import { updateFindingSchema } from "../schemas/scan.js";
import { fetchFileAtCommit, GithubApiError } from "../utils/githubApp.js";
import { getUserRepoToken, REPO_ACCESS_MESSAGES } from "../utils/userRepoAccess.js";
import { MAX_SNIPPET_FILE_CHARS, sliceLines } from "../utils/codeLines.js";

const findingsRouter = Router();

findingsRouter.get("/:findingId", requireVerified, async (req, res) => {
    // Validate that the user is authenticated
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({ error: "Login first!" });
    }

    // Validate the findingId
    const { findingId } = req.params;

    if (!findingId || !mongoose.isValidObjectId(findingId)) {
        return res.status(404).json({ error: "Finding not found." }); 
    }

    // Check the finding exists
    const finding = await Finding.findById( findingId ).lean();
    if (!finding) {
        return res.status(404).json({ error: "Finding not found." });
    }

    // Check if the finding belongs to a scan of the user
    const scan = await Scan.findOne({ _id: finding.scanId, userId }, { "repo.source": 1 }).lean();
    if (!scan) {
        return res.status(404).json({ error: "Finding not found." });
    }

    // "app" = private repo: the client must ask GET /findings/:id/code for the lines
    return res.status(200).json({ finding, repoSource: scan.repo?.source ?? null });

});

findingsRouter.patch("/:findingId", requireVerified, async (req, res) => {
    // Validate that the user is authenticated
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({ error: "Login first!" });
    }

    // Parse with zod
    const result = updateFindingSchema.safeParse(req.body);
    if (!result.success) {
        return res.status(400).json({ error: "Invalid request body." });
    }

    // Check if the finding exists
    const { findingId } = req.params;
    if (!findingId || !mongoose.isValidObjectId(findingId)) {
        return res.status(404).json({ error: "Finding not found." });
    }

    // Load finding and check if it belongs to a scan of the user
    const finding = await Finding.findById(findingId);
    if (!finding) {
        return res.status(404).json({ error: "Finding not found." });
    }

    const owns = await Scan.exists({ _id: finding.scanId, userId });
    if (!owns) {
        return res.status(404).json({ error: "Finding not found." });
    }

    // Update the finding
    finding.status = result.data.status;
    await finding.save();

    return res.status(200).json({ finding });
});

/**
 * GET /findings/:findingId/code
 * The lines of a PRIVATE repo finding (code scan read through the GitHub App).
 * The browser can't read a private file from GitHub, so the server does it with a fresh
 * one-repo token and sends back only the few lines around the finding. Nothing is cached.
 */
findingsRouter.get("/:findingId/code", requireVerified, async (req, res) => {
    res.setHeader("Cache-Control", "no-store"); // private code: no browser or proxy cache

    const userId = req.session.userId;
    const { findingId } = req.params;
    if (!userId || !findingId || !mongoose.isValidObjectId(findingId)) {
        return res.status(404).json({ error: "Finding not found." });
    }

    const finding = await Finding.findById(findingId).lean();
    if (!finding || finding.filePath === undefined || finding.filePath === null || typeof finding.lineNumber !== "number") {
        return res.status(404).json({ error: "Finding not found." });
    }

    // Ownership first, then the repo: a finding of someone else's scan is a 404
    const scan = await Scan.findOne({ _id: finding.scanId, userId }).lean();
    const repo = scan?.repo;
    if (!scan || !repo || repo.source !== "app" || typeof repo.sha !== "string") {
        return res.status(404).json({ error: "Finding not found." });
    }

    const access = await getUserRepoToken(userId, repo.owner, repo.name);
    if (!access.ok) {
        return res.status(access.error === "github_down" ? 502 : 403).json({ error: REPO_ACCESS_MESSAGES[access.error] });
    }

    try {
        const source: string = await fetchFileAtCommit(access.token, repo.owner, repo.name, repo.sha, finding.filePath);
        if (source.length > MAX_SNIPPET_FILE_CHARS) {
            return res.status(413).json({ error: "This file is too big to show." });
        }
        const end: number = typeof finding.endLineNumber === "number" ? finding.endLineNumber : finding.lineNumber;
        return res.status(200).json({ lines: sliceLines(source, finding.lineNumber, end) });
    } catch (error) {
        if (error instanceof GithubApiError && error.status === 404) {
            return res.status(404).json({ error: "This file is no longer on GitHub." });
        }
        if (error instanceof GithubApiError && error.status === 413) {
            return res.status(413).json({ error: "This file is too big to show." });
        }
        console.error("Reading private file from GitHub failed:", error);
        return res.status(502).json({ error: REPO_ACCESS_MESSAGES.github_down });
    }
});

export default findingsRouter;