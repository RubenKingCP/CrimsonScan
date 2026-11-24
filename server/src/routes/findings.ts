import { Router } from "express";
import { requireVerified } from "../middleware/requireVerified.js";
import { Scan } from "../model/Scan.js";
import mongoose from "mongoose";
import { Finding } from "../model/Finding.js";
import { updateFindingSchema } from "../schemas/scan.js";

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
    const finding = await Finding.findById({ findingId }).lean();
    if (!finding) {
        return res.status(404).json({ error: "Finding not found." });
    }

    // Check if the finding belongs to a scan of the user
    const owns = await Scan.exists({ _id: finding.scanId, userId });
    if (!owns) {
        return res.status(404).json({ error: "Finding not found." });
    }

    return res.status(200).json({ finding });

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

export default findingsRouter;