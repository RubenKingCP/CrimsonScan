import type { NextFunction, Request, Response } from "express";
import { User } from "../model/User.js";

/**
 * Lets only admins through. Must run after requireVerified, which checks the session.
 * The role is read from the database on every request, never from the session or
 * the client, so removing someone's admin role takes effect immediately.
 *
 * @param req - The request, with a logged-in session.
 * @param res - Answers 403 when the user is not an admin.
 * @param next - Called only for admins.
 *
 * @example
 * router.use(requireVerified, requireAdmin);
 */
export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const id: string | undefined = req.session.userId;
  const isAdmin: boolean = id !== undefined && (await User.exists({ _id: id, role: "admin" })) !== null;

  if (!isAdmin) {
    res.status(403).json({ error: "Admins only." });
    return;
  }

  next();
}
