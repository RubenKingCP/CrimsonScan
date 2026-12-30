import { Router } from "express";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { requireAdmin } from "../middleware/requireAdmin.js";
import { requireVerified } from "../middleware/requireVerified.js";
import { AllowedHost } from "../model/AllowedHost.js";
import { addAllowedHostSchema } from "../schemas/allowlist.js";

/** One row of GET /admin/allowlist. "env" rows come from SCAN_ALLOWLIST and can't be deleted. */
type AllowlistRow =
  | { readonly source: "env"; readonly hostname: string }
  | {
      readonly source: "db";
      readonly id: string;
      readonly hostname: string;
      readonly note: string | null;
      readonly createdAt: Date;
    };

const adminRouter = Router();

// Every route below needs a logged-in, verified admin
adminRouter.use(requireVerified, requireAdmin);

/** GET /admin/allowlist: every host that may be scanned, sorted by hostname. */
adminRouter.get("/allowlist", async (_req, res) => {
  const stored = await AllowedHost.find().lean();

  const hosts: AllowlistRow[] = [
    ...[...env.scanAllowlist].map((hostname: string): AllowlistRow => ({ source: "env", hostname })),
    ...stored.map((h): AllowlistRow => ({
      source: "db",
      id: String(h._id),
      hostname: h.hostname,
      note: h.note ?? null,
      createdAt: h.createdAt,
    })),
  ].sort((a: AllowlistRow, b: AllowlistRow): number => a.hostname.localeCompare(b.hostname));

  return res.status(200).json({ hosts });
});

/** POST /admin/allowlist: adds one host. 201, or 409 if it is already listed. */
adminRouter.post("/allowlist", async (req, res) => {
  const result = addAllowedHostSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ error: result.error.issues[0]?.message });
  }

  const userId: string | undefined = req.session.userId;
  if (!userId) {
    return res.status(401).json({ error: "Please log in." });
  }

  const { hostname, note } = result.data;
  const duplicate = { error: "This host is already on the allowlist." } as const;

  if (env.scanAllowlist.has(hostname)) {
    return res.status(409).json(duplicate);
  }

  try {
    const host = await AllowedHost.create({
      hostname,
      addedBy: userId,
      ...(note ? { note } : {}),
    });
    return res.status(201).json({ id: host.id, hostname: host.hostname });
  } catch (error: unknown) {
    // The unique index decides, so two requests at once can't both add the host
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) {
      return res.status(409).json(duplicate);
    }
    throw error;
  }
});

/** DELETE /admin/allowlist/:id: removes one stored host. */
adminRouter.delete("/allowlist/:id", async (req, res) => {
  const { id } = req.params;
  const notFound = { error: "Host not found." } as const;

  // Check the format before querying: Mongoose throws a CastError on ids like "abc"
  if (!id || !mongoose.isValidObjectId(id)) {
    return res.status(404).json(notFound);
  }

  const removed = await AllowedHost.findByIdAndDelete(id);
  if (!removed) {
    return res.status(404).json(notFound);
  }

  return res.status(204).send();
});

export default adminRouter;
