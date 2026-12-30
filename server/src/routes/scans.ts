import { Router } from "express";
import { requireVerified } from "../middleware/requireVerified.js";
import { scanLimiter } from "../middleware/rateLimit.js";
import { createScanSchema, listScansQuerySchema } from "../schemas/scan.js";
import { env } from "../config/env.js";
import { isHostAllowed } from "../utils/allowlist.js";
import { isSafeUrl } from "../utils/ssrf.js";
import { parseGithubRepo, toRepoUrl } from "../utils/githubRepo.js";
import { getAppRepoInfo, getPublicRepoInfo, RepoError } from "../scanner/github/repoApi.js";
import { findInstallationForOwner, getRepoToken, type RepoAccessError } from "../utils/githubApp.js";
import { loadInstallations, REPO_ACCESS_MESSAGES } from "../utils/userRepoAccess.js";
import type { RepoSource } from "../types/scan.js";
import { Scan, type ScanListRow } from "../model/Scan.js";
import mongoose from "mongoose";
import { Finding } from "../model/Finding.js";
import { SEVERITY_ORDER } from "../utils/severity.js";


const scansRouter = Router();


/**
 * POST /scans
 * Creates a new scan for the logged-in user.
 * Validates the request body and checks for an existing active scan.
 * Website scans: only hosts on SCAN_ALLOWLIST may be scanned (403 otherwise).
 * Code scans ("code"): a PUBLIC GitHub repo, or a private one the user shared through
 * the GitHub App (source "app"). Anything else: 400.
 * Limited to 4 created scans per 10 minutes per user (429 after that).
 * Returns the ID of the newly created scan.
 */
scansRouter.post("/", requireVerified, scanLimiter, async (req, res) => {

    const userId = req.session.userId;
    if (!userId) {
        return res.status(401).json({ error: "Login first!" });
    }

    // Validate the request body against the schema
    const result = createScanSchema.safeParse(req.body);

    if (!result.success) {
        return res.status(400).json({ error: result.error.issues[0]?.message });
    }

    // Deconstruct the validated data
    const { target, type } = result.data;

    // Code scans: the target is a GitHub repo, and we only ever talk to github.com.
    // Website scans: the target gets attacked, so the allowlist + SSRF checks apply.
    let scanTarget: string;
    let repoFields: { readonly owner: string; readonly name: string; readonly source: RepoSource } | undefined;
    let source: RepoSource = "public";
    let appError: RepoAccessError | undefined; // why the App could not read it (shown if it isn't public either)
    if (type === "code") {
        const repo = parseGithubRepo(target);
        if (repo === null) {
            return res.status(400).json({ error: "Enter a GitHub repository URL like https://github.com/owner/repo." });
        }
        // Private repo of a connected GitHub account? Then read it through the GitHub App.
        // The token here only proves access and is thrown away; the runner gets a fresh one.
        const installations = await loadInstallations(userId);
        if (findInstallationForOwner(installations, repo.owner) !== undefined) {
            const access = await getRepoToken(installations, repo.owner, repo.repo);
            if (access.ok) {
                try {
                    await getAppRepoInfo(repo, access.token);
                    source = "app";
                } catch (err: unknown) {
                    if (err instanceof RepoError) return res.status(400).json({ error: err.message });
                    console.error("[scans] GitHub lookup failed:", err);
                    return res.status(502).json({ error: REPO_ACCESS_MESSAGES.github_down });
                }
            } else if (access.error === "github_down") {
                return res.status(502).json({ error: REPO_ACCESS_MESSAGES.github_down });
            } else {
                appError = access.error;
            }
            // not_shared / uninstalled: maybe it is a public repo, try that below
        }

        // Public repo: fail fast with a clear message (private, missing, too big) instead of a failed scan later.
        if (source === "public") {
            try {
                await getPublicRepoInfo(repo);
            } catch (err: unknown) {
                if (err instanceof RepoError) {
                    const message: string = appError !== undefined ? REPO_ACCESS_MESSAGES[appError] : err.message;
                    return res.status(400).json({ error: message });
                }
                console.error("[scans] GitHub lookup failed:", err);
                return res.status(502).json({ error: "Could not reach GitHub. Try again in a minute." });
            }
        }
        scanTarget = toRepoUrl(repo); // one spelling per repo (no ".git", no trailing "/")
        repoFields = { owner: repo.owner, name: repo.repo, source };
    } else {
        // Scans leave from the home IP, so only allowlisted hosts may be scanned
        if (!isHostAllowed(target, env.scanAllowlist)) {
            return res.status(403).json({ error: "This site is not on the allowlist." });
        }

        // Check if the URL is safe (DNS lookup, can be slow)
        const safe = await isSafeUrl(target);
        if (!safe) {
            return res.status(400).json({ error: "Unsafe URL provided." });
        }
        scanTarget = target;
    }

    // One active scan per user. Checked as late as possible, right before the create,
    // to keep the check-then-act gap small. A double-click can still slip through;
    // a partial unique index on { userId } (status pending/in_progress) would close it.
    const hasActiveScan = await Scan.exists({ userId, status: { $in: ["pending", "in_progress"] } });
    if (hasActiveScan) {
        return res.status(409).json({ error: "You already have a scan running. Wait for it to finish." });
    }

    const scan = await Scan.create({
        userId,
        target: scanTarget,
        type,
        ...(repoFields !== undefined && { repo: repoFields }),
    });

    return res.status(201).json({ message: "Scan created successfully", scanId: scan._id });
})

/** 
 * GET /scans
 * Returns a paginated list of scans for the logged-in user.
 * Each scan includes its target, type, status, creation date, and severity counts.
 * The response also indicates if there is a next page of results.
 */
scansRouter.get("/", requireVerified, async (req, res) => {
    // Validate that the user is authenticated
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({ error: "Login first!" });
    }

    // Parse query to get page and limit, with defaults
    const result = listScansQuerySchema.safeParse(req.query);

    if (!result.success) {
        return res.status(400).json({ error: result.error.issues[0]?.message });
    }

 
    // Pagination logic
    const rowsPerPage = result.data.limit;
    const page = result.data.page;

    // Fetch the scans for the user, sorted by creation date, with pagination
    const scansInPage: ScanListRow[] = await Scan.find({ userId })
        .sort({ createdAt: -1 })
        .skip((page - 1) * rowsPerPage)
        .limit(rowsPerPage + 1)  // Fetch one extra to check if there's a next page
        .select("target type status createdAt counts")
        .lean<ScanListRow[]>();
    

    // Check rows
    const hasNextPage = scansInPage.length > rowsPerPage;
    if (hasNextPage) {
        scansInPage.pop();  // Remove the extra scan used for checking next page
    }


    return res.status(200).json({ scans: scansInPage, hasNextPage, page });
})


/**
 * GET /scans/:scanId
 * Returns one scan, but only if it belongs to the logged-in user.
 * A malformed id, a missing scan and someone else's scan all return
 * the same 404, so the response never reveals which ids exist.
 */
scansRouter.get("/:scanId", requireVerified, async (req, res) => {
  const userId = req.session.userId;
  if (!userId) {
    return res.status(401).json({ error: "Login first!" });
  }

  const { scanId } = req.params;

  // Check the format BEFORE querying: Mongoose throws a CastError on ids like "abc".
  if (!scanId || !mongoose.isValidObjectId(scanId)) {
    return res.status(404).json({ error: "Scan not found." });
  }

  // Filtering by userId too prevents IDOR: you can't read another user's scan.
  const scan = await Scan.findOne({ _id: scanId, userId });
  if (!scan) {
    return res.status(404).json({ error: "Scan not found." });
  }

 


  // Get findings for this scan, sorted by severity (critical first) and then by ruleId.
  const findings = await Finding.find({ scanId: scan._id }).lean();
  findings.sort((a, b) => {
    const severityDiff = SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity];
    if (severityDiff !== 0) {
      return severityDiff;
    }
    return a.ruleId.localeCompare(b.ruleId);
  });


  // No check for this since empty arrays are valid

  return res.status(200).json({ scan, findings });
});

/**
 * DELETE /scans/:scanId
 * Deletes a scan and its findings, but only if it belongs to the logged-in user.
 * A malformed id, a missing scan and someone else's scan all return
 */
scansRouter.delete("/:scanId", requireVerified, async (req, res) => {
  const userId = req.session.userId;
  
  if (!userId) {
    return res.status(401).json({ error: "Login first!" });
  }

  // Validate the scanId parameter
  const { scanId } = req.params;

  if (!scanId || !mongoose.isValidObjectId(scanId)) {
    return res.status(404).json({ error: "Scan not found." });
  }

  // Find the scan and delete it
  const scan = await Scan.findOneAndDelete({ 
    _id: scanId, 
    userId,
    status: { $in: ["pending", "failed", "completed"]},   // Only allow deletion of pending or failed scans
  });

  if (!scan) {
    // Check if scans exist
    if (await Scan.exists({ _id: scanId , userId})) {
      return res.status(409).json({ error: "Scan is running!" });
    }
    return res.status(404).json({ error: "Scan not found." });
  }

  await Finding.deleteMany({ scanId: scan._id });

  return res.status(204).send();  // No content
});
export default scansRouter;