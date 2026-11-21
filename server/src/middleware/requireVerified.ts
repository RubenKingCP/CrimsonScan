import type { Request, Response, NextFunction } from "express";
import { User } from "../model/User.js";
import { destroySession } from "../utils/session.js";

export async function requireVerified(req: Request, res: Response, next: NextFunction) {
  // Not logged in
  const id = req.session.userId;
  if (!id) {
    res.status(401).json({ message: "Please log in." });
    return;
  }

  const user = await User.findById(id).exec();

  // Account deleted, or password was reset since this session was created
  if (!user || user.sessionVersion !== req.session.sessionVersion) {
    await destroySession(req);
    res.status(401).json({ message: "Please log in." });
    return;
  }

  // The real job of this middleware: block unverified accounts
  if (!user.emailVerified) {
    res.status(403).json({ message: "Please verify your email first." });
    return;
  }

  // All good: continue to the route
  next();
}