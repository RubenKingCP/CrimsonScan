import type { Request } from "express";

// Turns express-session's callback-style regenerate() into something we can await
export function regenerateSession(req: Request): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) {
        reject(err);   // failed → the caller's await throws this error
        return;
      }
      resolve();       // done → the caller's await continues
    });
  });
}

// Destroy session
export function destroySession(req: Request): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    req.session.destroy((err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
}

// Save session
export function saveSession(req: Request): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    req.session.save((err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
}