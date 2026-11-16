import rateLimit from "express-rate-limit";

export const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, //Min * sec * ms
    limit: 10, // Limit to 10 requests per window
    standardHeaders: 'draft-8', // sends rate limit headers to show how many tries left
    legacyHeaders: false, // Ignore old headers
    skipSuccessfulRequests: true, // Checdks only failures
    message: { message: "Too many logins failed attempts, please try again later."}
});

export const signupLimiter  = rateLimit({
    windowMs: 2 * 60 * 60 * 1000, //Hours * Min * sec * ms
    limit: 6, // Limit to 6 requests per window
    standardHeaders: 'draft-8', // sends rate limit headers to show how many tries left
    legacyHeaders: false, // Ignore old headers
    message: { message: "Too many register attempts, please try again later."}
});

export const resendLimiter = rateLimit({
    windowMs: 1000 * 60 * 60 * 3, // Hours * Min * sec * ms
    limit: 4, // 4 requests per windows 
    standardHeaders: 'draft-8', // sends rate limit headers to show how many tries left
    legacyHeaders: false, // Ignore old headers
    message: { message: "Too many resend attempts, please try again later."}
});