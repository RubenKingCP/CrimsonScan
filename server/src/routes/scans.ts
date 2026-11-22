import { Router } from "express";
import { requireVerified } from "../middleware/requireVerified.js";
import { createScanSchema } from "../schemas/scan.js";
import { isSafeUrl } from "../utils/ssrf.js";
import { Scan } from "../model/Scan.js";
import mongoose from "mongoose";
import { Finding } from "../model/Finding.js";


const scansRouter = Router();


scansRouter.post("/", requireVerified, async (req, res) => {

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

    // Check if the URL is safe
    const safe = await isSafeUrl(target);

    if (!safe) {
        return res.status(400).json({ error: "Unsafe URL provided." });
    }

    // If the URL is safe, create the scan
    const scan = await Scan.create({ userId, target, type });

    return res.status(201).json({ message: "Scan created successfully", scanId: scan._id });
})

scansRouter.get("/", requireVerified, async (req, res) => {
    // Validate that the user is authenticated
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({ error: "Login first!" });
    }

    // Fetch scans for the authenticated user
    const scans = await Scan.find({ userId }).sort({ createdAt: -1 });

    if (!scans) {
        return res.status(404).json({ error: "No scans found for this user." });
    }

    return res.status(200).json({ scans });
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

  // Set findings order
  const SEVERITY_ORDER = { critical: 3, high: 2, medium: 1, low: 0 } as const;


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



export default scansRouter;