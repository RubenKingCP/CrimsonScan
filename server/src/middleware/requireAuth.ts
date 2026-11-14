// Middleware ot make sure the user is logged in before use

import type { NextFunction, Request, Response } from "express";

export function requireAuth(
    req: Request,
    res: Response,
    next: NextFunction
) {

    // Read user session
    const id = req.session.userId;

    if(!id) {
        res.status(401).json({message: "User is not logged in!"});
        return;
    }

    // If id exists call next in chain
    next();
}