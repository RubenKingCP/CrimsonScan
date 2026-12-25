import { Router } from "express";
import { requireVerified } from "../middleware/requireVerified.js";
import { scanLimiter } from "../middleware/rateLimit.js";
import { createScanSchema, listScansQuerySchema } from "../schemas/scan.js";
import { env } from "../config/env.js";
import { isHostAllowed, normalizeHost } from "../utils/allowlist.js";
import { isSafeUrl } from "../utils/ssrf.js";
import { AllowedHost } from "../model/AllowedHost.js";
import { Scan, type ScanListRow } from "../model/Scan.js";
import mongoose from "mongoose";
import { Finding } from "../model/Finding.js";
import { SEVERITY_ORDER } from "../utils/severity.js";


const scansRouter = Router();


/**
 * POST /scans
 * Creates a new scan for the logged-in user.
 * Validates the request body and checks for an existing active scan.
 * Only hosts on SCAN_ALLOWLIST or in the AllowedHost collection may be scanned (403 otherwise).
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

    // Scans leave from the home IP, so only allowlisted hosts may be scanned.
    // Allowed = in SCAN_ALLOWLIST or in the database. If the database fails, no scan is created.
    const hostAllowed = isHostAllowed(target, env.scanAllowlist)
        || (await AllowedHost.exists({ hostName: normalizeHost(target) })) !== null;
    if (!hostAllowed) {
        return res.status(403).json({ error: "This site is not on the allowlist." });
    }

    // Check if the URL is safe (DNS lookup, can be slow)
    const safe = await isSafeUrl(target);
    if (!safe) {
        return res.status(400).json({ error: "Unsafe URL provided." });
    }

    // One active scan per user. This check answers the common case early;
    // the partial unique index on Scan stops requests that arrive at the same moment.
    const hasActiveScan = await Scan.exists({ userId, status: { $in: ["pending", "in_progress"] } });
    if (hasActiveScan) {
        return res.status(409).json({ error: "You already have a scan running. Wait for it to finish." });
    }

    try {
        const scan = await Scan.create({ userId, target, type });
        return res.status(201).json({ message: "Scan created successfully", scanId: scan._id });
    } catch (error) {
        // Duplicate key: another request created the active scan first
        if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) {
            return res.status(409).json({ error: "You already have a scan running. Wait for it to finish." });
        }
        throw error;
    }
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