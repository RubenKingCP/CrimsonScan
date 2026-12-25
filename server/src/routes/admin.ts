import { Router } from "express";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { AllowedHost } from "../model/AllowedHost.js";
import { addHostSchema } from "../schemas/admin.js";
import { isReachable } from "../utils/reachable.js";
import { isSafeUrl } from "../utils/ssrf.js";

// Mounted behind requireVerified + requireAdmin in app.ts
const adminRouter = Router();

/**
 * GET /admin/hosts
 * Returns every host that may be scanned, in alphabetical order.
 * hosts = from the database (can be removed), fixedHosts = from SCAN_ALLOWLIST.
 */
adminRouter.get("/hosts", async (_req, res) => {
    const hosts = await AllowedHost.find().sort({ hostName: 1 }).select("hostName createdAt").lean();
    return res.status(200).json({ hosts, fixedHosts: [...env.scanAllowlist].sort() });
});

/**
 * POST /admin/hosts
 * Adds a host, if it is a public site that answers.
 * 400 = not a URL, not public or no answer. 409 = already in the list.
 */
adminRouter.post("/hosts", async (req, res) => {
    const result = addHostSchema.safeParse(req.body);
    if (!result.success) {
        return res.status(400).json({ error: result.error.issues[0]?.message });
    }
    const hostName = result.data.host;

    // SSRF check BEFORE the request, so the server never contacts a private address
    if (!(await isSafeUrl(`https://${hostName}`))) {
        return res.status(400).json({ error: "This site does not exist or is not public." });
    }
    if (!(await isReachable(hostName))) {
        return res.status(400).json({ error: "This site did not respond." });
    }

    try {
        const host = await AllowedHost.create({ hostName });
        return res.status(201).json({ host: { _id: host._id, hostName: host.hostName, createdAt: host.createdAt } });
    } catch (error) {
        // Duplicate key: the host is already stored
        if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) {
            return res.status(409).json({ error: "This site is already on the list." });
        }
        throw error;
    }
});

/**
 * DELETE /admin/hosts/:hostId
 * Removes a host. New scans of it are refused from then on.
 */
adminRouter.delete("/hosts/:hostId", async (req, res) => {
    const { hostId } = req.params;
    if (!mongoose.isValidObjectId(hostId)) {
        return res.status(404).json({ error: "Site not found." });
    }

    const host = await AllowedHost.findByIdAndDelete(hostId);
    if (!host) {
        return res.status(404).json({ error: "Site not found." });
    }
    return res.status(204).send();
});

export default adminRouter;
