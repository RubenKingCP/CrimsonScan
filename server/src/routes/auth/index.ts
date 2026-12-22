import { Router } from "express";
import sessionRouter from "./session.js";
import verificationRouter from "./verification.js";
import githubRouter from "./github.js";
import googleRouter from "./google.js";
// import passwordRouter from "./password.js"; // Step 12

const authRouter = Router();

// Each sub-router uses paths like "/login". They all end up under /auth
authRouter.use(sessionRouter);       // /signup, /login, /logout, /me
authRouter.use(verificationRouter);  // /verify-email, /resend-verification
authRouter.use(githubRouter);        // /github, /github/callback
authRouter.use(googleRouter);        // /google, /google/callback
// authRouter.use(passwordRouter);   // /forgot-password, /reset-password

export default authRouter;