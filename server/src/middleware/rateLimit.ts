import rateLimit from "express-rate-limit";
import { oauthFail } from "../utils/oauth.js";

// Shared by every limiter
const baseOptions = {
    standardHeaders: "draft-8", // Sends headers showing how many tries are left
    legacyHeaders: false, // Ignore old headers
} as const;

// The client reads "error" from failed responses, so every message uses that key

export const loginLimiter = rateLimit({
    ...baseOptions,
    windowMs: 15 * 60 * 1000, // Min * sec * ms
    limit: 10, // 10 failed logins per window
    skipSuccessfulRequests: true, // Count only failures
    message: { error: "Too many failed login attempts, please try again later." }
});

export const signupLimiter = rateLimit({
    ...baseOptions,
    windowMs: 2 * 60 * 60 * 1000, // Hours * min * sec * ms
    limit: 6, // 6 requests per window
    message: { error: "Too many register attempts, please try again later." }
});

export const resendLimiter = rateLimit({
    ...baseOptions,
    windowMs: 3 * 60 * 60 * 1000, // Hours * min * sec * ms
    limit: 5, // 5 requests per window
    message: { error: "Too many resend attempts, please try again later." }
});

export const forgotLimiter = rateLimit({
    ...baseOptions,
    windowMs: 3 * 60 * 60 * 1000, // Hours * min * sec * ms
    limit: 5, // 5 requests per window
    message: { error: "Too many password reset requests, please try again later." }
});

export const resetLimiter = rateLimit({
    ...baseOptions,
    windowMs: 15 * 60 * 1000, // Min * sec * ms
    limit: 10, // 10 requests per window
    message: { error: "Too many password reset attempts, please try again later." }
});

// Each call makes a new limiter, so every provider keeps its own count
const createOAuthLimiter = () => rateLimit({
    ...baseOptions,
    windowMs: 30 * 60 * 1000, // Min * sec * ms
    limit: 10, // 10 requests per window
    // The browser navigates here directly, so go back to login instead of showing JSON
    handler: (_req, res) => oauthFail(res, "oauth_rate_limited")
});

export const githubLimiter = createOAuthLimiter();
export const googleLimiter = createOAuthLimiter();

// Must run after requireVerified, which guarantees a logged-in user
export const scanLimiter = rateLimit({
    ...baseOptions,
    windowMs: 10 * 60 * 1000, // Min * sec * ms
    limit: 4, // 4 scans per window
    skipFailedRequests: true, // Bad URLs (400) or an already running scan (409) don't use up a try
    keyGenerator: (req) => String(req.session.userId), // Count per user, not per IP
    message: { error: "Too many scans started, please try again later." }
});
export const githubAppLimiter = createOAuthLimiter();
