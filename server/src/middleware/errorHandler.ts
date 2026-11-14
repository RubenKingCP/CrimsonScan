import type { Request, Response, NextFunction } from "express";

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction,      
) {
  // log the full error in the terminal
  console.error(err);

  // generic answer, no details
  res.status(500).json({ message: "An error occurred with the server please try again!" });
}