import type { Request, Response, NextFunction } from "express";
import { User } from "../db/User.js";

// Use AFTER requireAuth: requireAuth, requireVerified, handler
export async function requireVerified(req: Request, res: Response, next: NextFunction) {
  // 1. Cheap check first (also narrows the type from string | undefined to string)
  const id = req.session.userId;
  if (!id) {
    res.status(401).json({ message: "Please log in." });
    return;
  }

  // 2. Then the DB work
  const user = await User.findById(id).exec();

  // Account deleted while the session was still alive
  if (!user) {
    res.status(401).json({ message: "Please log in." });
    return;
  }

  // 3. The real job of this middleware
  if (!user.emailVerified) {
    res.status(403).json({ message: "Please verify your email first." });
    return;
  }

  // 4. All good: pass to the next middleware / route
  next();
}