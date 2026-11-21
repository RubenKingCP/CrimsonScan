import { Router } from "express";
import { requireVerified } from "../middleware/requireVerified.js";
import { createScanSchema } from "../schemas/scan.js";
import { isSafeUrl } from "../utils/ssrf.js";
import { Scan } from "../model/Scan.js";


const scansRouter = Router();


scansRouter.post("/", requireVerified, async (req, res) => {
    
    const userId = req.session.userId;
    if (!userId) {
        return res.status(401).json({ error: "Not authenticated" });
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

export default scansRouter;