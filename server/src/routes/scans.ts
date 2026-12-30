import { Router } from "express";
import { requireVerified } from "../middleware/requireVerified.js";
import { scanLimiter } from "../middleware/rateLimit.js";
import { codeLinkSchema, createScanSchema, listScansQuerySchema } from "../schemas/scan.js";
import { linkScanToCode } from "../scanner/linkScan.js";
import type { CodeRoute } from "../types/codeMap.js";
import { env } from "../config/env.js";
import { isHostAllowed } from "../utils/allowlist.js";
import { isSafeUrl } from "../utils/ssrf.js";
import { parseGithubRepo, toRepoUrl } from "../utils/githubRepo.js";
import { getPublicRepoInfo, RepoError } from "../scanner/github/repoApi.js";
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
 * Code scans ("code"): the target must be a PUBLIC GitHub repo URL (400 otherwise).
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
    let repoFields: { readonly owner: string; readonly name: string } | undefined;
    if (type === "code") {
        const repo = parseGithubRepo(target);
        if (repo === null) {
            return res.status(400).json({ error: "Enter a GitHub repository URL like https://github.com/owner/repo." });
        }
        // Fail fast with a clear message (private, missing, too big) instead of a failed scan later.
        try {
            await getPublicRepoInfo(repo);
        } catch (err: unknown) {
            if (err instanceof RepoError) {
                return res.status(400).json({ error: err.message });
            }
            console.error("[scans] GitHub lookup failed:", err);
            return res.status(502).json({ error: "Could not reach GitHub. Try again in a minute." });
        }
        scanTarget = toRepoUrl(repo); // one spelling per repo (no ".git", no trailing "/")
        repoFields = { owner: repo.owner, name: repo.repo };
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
    const filter = result.data.type === undefined ? { userId } : { userId, type: result.data.type };
    const scansInPage: ScanListRow[] = await Scan.find(filter)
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
  // codeRoutes is the code scan's route map: big and only needed for linking.
  const scan = await Scan.findOne({ _id: scanId, userId }).select("-codeRoutes");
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
 * POST /scans/:scanId/code-link  body { codeScanId }
 * Links the findings of a completed website scan to a completed code scan of the
 * same user: each finding gets `codeLinks` ("possible cause in code").
 * Both scans must belong to the user (404 otherwise, like GET).
 * Linking again replaces the old links.
 */
scansRouter.post("/:scanId/code-link", requireVerified, async (req, res) => {
  const userId = req.session.userId;
  if (!userId) {
    return res.status(401).json({ error: "Login first!" });
  }

  const { scanId } = req.params;
  if (!scanId || !mongoose.isValidObjectId(scanId)) {
    return res.status(404).json({ error: "Scan not found." });
  }

  const body = codeLinkSchema.safeParse(req.body);
  if (!body.success) {
    return res.status(400).json({ error: body.error.issues[0]?.message });
  }

  // userId in BOTH queries: you can't link to (or read the routes of) someone else's scan.
  const websiteScan = await Scan.findOne({ _id: scanId, userId }, { type: 1, status: 1 }).lean();
  if (!websiteScan) {
    return res.status(404).json({ error: "Scan not found." });
  }
  if (websiteScan.type === "code") {
    return res.status(400).json({ error: "Pick a website scan to link, not a code scan." });
  }
  if (websiteScan.status !== "completed") {
    return res.status(409).json({ error: "Wait for the scan to finish first." });
  }

  const codeScan = await Scan.findOne(
    { _id: body.data.codeScanId, userId, type: "code" },
    { status: 1, repo: 1, codeRoutes: 1 },
  ).lean();
  if (!codeScan) {
    return res.status(404).json({ error: "Code scan not found." });
  }
  const sha: string | null | undefined = codeScan.repo?.sha;
  if (codeScan.status !== "completed" || codeScan.repo == null || sha == null) {
    return res.status(409).json({ error: "That code scan has not finished." });
  }

  const result = await linkScanToCode(websiteScan._id, {
    _id: codeScan._id,
    repo: { owner: codeScan.repo.owner, name: codeScan.repo.name, sha },
    // Copy field by field: the stored array is typed as Mongoose subdocuments.
    codeRoutes: (codeScan.codeRoutes ?? []).map((r): CodeRoute => ({
      method: r.method,
      pattern: r.pattern,
      file: r.file,
      line: r.line,
      handlerFile: r.handlerFile,
      handlerLine: r.handlerLine,
      files: r.files ?? [],
    })),
  });
  await Scan.updateOne({ _id: websiteScan._id }, { $set: { linkedCodeScanId: codeScan._id } });

  return res.status(200).json(result);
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