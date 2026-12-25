import type { NextFunction, Request, Response } from "express";
import { User } from "../model/User.js";

/**
 * Lets only admins through. Must run after requireVerified.
 * Everyone else gets a 404, so the response does not reveal the admin routes.
 *
 * @example
 * app.use("/admin", requireVerified, requireAdmin, adminRouter);
 */
export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const user = await User.findById(req.session.userId).exec();

  // ?. because the account may have been deleted in the meantime
  if (user?.role !== "admin") {
    res.status(404).json({ error: "Not found." });
    return;
  }

  next();
}
