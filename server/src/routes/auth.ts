import { Router } from "express";
import { emailSchema, loginSchema, signupSchema, tokenSchema } from "../validation/auth.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { User } from "../db/User.js";
import mongoose from "mongoose";
import { loginLimiter, resendLimiter, signupLimiter } from "../middleware/rateLimit.js";
import { destroySession, regenerateSession, saveSession } from "../utils/session.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { env } from "../config/env.js";
import { createToken, hashToken } from "../utils/token.js";
import { sendVerificationMail } from "../utils/email.js";
import type { Response as ExpressResponse } from "express";
import { exchangeCodeForToken, findOrCreateGithubUser, getGithubUser, getPrimaryVerifiedEmail } from "../utils/github.js";

const authRouter = Router();
const DUMMY_HASH = "$2b$12$jQvtZlXf69KTFf.o/CwmNe6cL/HYO2tFj4r1qeCAbOHtd8..rXz8a"
const INVALID_LOGIN = "Invalid email or password."
const RESEND_MESSAGE = "If account exists and not verified, we sent an email!";

// Small helper so every failure looks the same to the user
function oauthFail(res: ExpressResponse, reason: "oauth_failed" | "oauth_cancelled") {
    return res.redirect(`${env.CLIENT_URL}/login?error=${reason}`);
}

authRouter.post("/signup", signupLimiter, async (req, res) => {
    // Safe request parse with zod
    const result = signupSchema.safeParse(req.body);

    if (!result.success) {
        return res.status(400).json({ message: result.error.issues[0]?.message });
    }

    try {
        // Hash user password
        const hashedPass = await hashPassword(result.data.password);

        // Get hashed token for verification
        const { token, tokenHash } = createToken();

        // Save user info + hashed password
        const user = await User.create({
            name: result.data.name,
            email: result.data.email,
            passwordHash: hashedPass,
            verification_token_hash: tokenHash,
            verification_token_expiry_date: new Date(Date.now() + 24 * 60 * 60 * 1000)
        })


        // Send verification email to user with token
        try {
            await sendVerificationMail(user.email, token);
        } catch (error) {
            console.error("Failed to send verification email:", error);
        }


        // Return required user info
        res.status(201).json({
            message: "Account created!",
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                emailVerified: user.emailVerified
            }
        });
    } catch (error) {
        // Duplicate accoutn error
        if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) {
            res.status(409).json({ message: "An account with this email already exists!" });
        } else
            throw error;
    }
})

authRouter.post("/verify-email", async (req, res) => {
    // Parse token
    const result = tokenSchema.safeParse(req.body);

    // Check if empty token TODO: Chnage to middlwaare possibly
    if (!result.success) {
        return res.status(400).json({ message: result.error.issues[0]?.message });
    }
    // Hash parsed token 
    const hashedToken = hashToken(result.data?.token);

    // Find user with hashed token and tokjen that hasnt expired
    const user = await User.findOne({
        verification_token_hash: hashedToken,
        verification_token_expiry_date: { $gt: new Date(Date.now()) }
    }).exec();

    // CHeck if user exists 
    if (!user) {
        return res.status(400).json({ message: "Invalid or expired link." });
    }


    // Set verificaiton token to true
    user.emailVerified = true;

    // Set the date and token to null
    user.verification_token_expiry_date = null;
    user.verification_token_hash = null;

    // Save the veirficaiton to database
    await user.save();

    // Return pass status
    return res.status(200).json({ message: "Account verified!" });
});



authRouter.post("/resend-verification", resendLimiter, async (req, res) => {

    // Safe prase email iwth zod
    const result = emailSchema.safeParse(req.body);

    // Check if the parsing was success
    if (!result.success) {
        return res.status(400).json({ message: result.error.issues[0]?.message });
    }

    // Get user by email
    const user = await User.findOne({
        email: result.data.email
    })

    // Only if user doesnt exists or is verified
    if (!user || user.emailVerified) {
        // Rertuhn same message as the succes to prevent info for the attacker
        return res.status(200).json({ message: RESEND_MESSAGE });
    }

    // Create new token
    const { token, tokenHash } = createToken();

    // Save the new token to the user and renew verificaion date
    user.verification_token_hash = tokenHash;
    user.verification_token_expiry_date = new Date(Date.now() + 1000 * 60 * 60 * 24);

    // Save new user
    await user.save();


    try {
        await sendVerificationMail(user.email, token);
    } catch (error) {
        console.error("Failed to resend verification email:", error);
    }

    // Return message and staus 200
    return res.status(200).json({ message: RESEND_MESSAGE });
})

authRouter.post("/login", loginLimiter, async (req, res) => {
    // Safe parse with zod
    const result = loginSchema.safeParse(req.body);

    if (!result.success) {
        return res.status(400).json({ message: result.error.issues[0]?.message });
    }

    // Get password form body
    const password = result.data.password;

    // Find user from database
    const user = await User.findOne({ email: result.data.email }).select("+passwordHash").exec();

    if (!user || !user.passwordHash) {
        // Dummy data verify password for secuirty bcrypt slow use
        await verifyPassword(password, DUMMY_HASH);
        return res.status(401).json({ message: INVALID_LOGIN });
    }

    // Get matching password status
    const passed = await verifyPassword(password, user.passwordHash);

    // Password check with no info
    if (!passed) {
        return res.status(401).json({ message: INVALID_LOGIN })
    }

    // Check if user is verified
    if (!user.emailVerified)
        return res.status(403).json({ message: "Please verify your email first." })
    // Regenerate session
    await regenerateSession(req);

    // St user id
    req.session.userId = user.id;

    // Assign lastLogin to the user
    user.lastLoginAt = new Date();

    // Save new user login to database
    await user.save();

    // Return user information needed
    return res.status(200).json(
        {
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                emailVerified: user.emailVerified
            }
        }
    )
})

authRouter.get("/me", requireAuth, async (req, res) => {
    // Get user id
    const userId = req.session.userId;

    //keeps TS honest but already checked from requireAuth
    if (!userId) {
        return res.status(401).json({ message: "Please log in." });
    }

    // Find user in database based on userId
    const user = await User.findById(userId);

    // No user (deleted account or old session) → end the session and stop
    if (!user) {
        await destroySession(req);                                   // ← the TODO, done
        return res.status(401).json({ message: "Please log in." });  // ← return + same generic message
    }

    // ← no more ?. : after the return above, TS knows user exists
    return res.status(200).json({
        user: {
            id: user.id,
            name: user.name,
            email: user.email,
            emailVerified: user.emailVerified,
        },
    });
});

authRouter.post("/logout", requireAuth, async (req, res) => {
    const userId = req.session.userId;

    // Destroy server session
    await destroySession(req);

    // Clear cookie
    res.clearCookie(env.COOKIE_NAME);
    return res.status(204).json({ message: "Logged out successfully!" });
})


// Github OAuth authentication route
authRouter.get("/github", async (req, res) => {
    // Create state token for CSRF protection
    const { token } = createToken();

    // Store the state token in the session
    req.session.stateToken = token;

    // Save session to ensure the state token is stored before redirecting
    await saveSession(req);

    // Redirect to GitHub OAuth with state token
    res.redirect(`https://github.com/login/oauth/authorize?client_id=${env.GITHUB_CLIENT_ID}&redirect_uri=${env.GITHUB_REDIRECT_URI}&state=${token}&scope=user:email`);
});

// Github OAuth callback route
authRouter.get("/github/callback", async (req, res) => {
    const { code, state } = req.query;

    // Check if state token matches the one stored in the session or if it is undefined
    if (state !== req.session.stateToken || !state || typeof state !== "string") {
        console.error("GitHub OAuth callback state mismatch or missing:", { state, sessionState: req.session.stateToken });
        return oauthFail(res, "oauth_failed");
    }

    // Remove the state token from the session after validation
    delete req.session.stateToken;

    // Check for the ?error query parameter in the callback URL
    if (req.query.error) {
        console.error("GitHub OAuth callback error:", req.query.error);
        return oauthFail(res, "oauth_cancelled");
    }

    // Code checks
    if (!code || typeof code !== "string") {
        console.error("GitHub OAuth callback missing code or state:", { code, state });
        return oauthFail(res, "oauth_failed");
    }

    try {
        const token = await exchangeCodeForToken(code);
        const ghUser = await getGithubUser(token);
        const email = await getPrimaryVerifiedEmail(token);

        console.log("GitHub user:", ghUser.id, ghUser.login, email); // temp

        // next: find-or-create → regenerateSession → redirect to dashboard
        // Find user by GitHub ID or email
        const user = await findOrCreateGithubUser(ghUser, email);

        await regenerateSession(req);
        req.session.userId = user.id;
        user.lastLoginAt = new Date();
        await user.save();

        // Save session
        await saveSession(req);

        return res.redirect(`${env.CLIENT_URL}/dashboard`);
    } catch (error) {
        console.error("GitHub OAuth failed:", error);
        return oauthFail(res, "oauth_failed");
    }


});

export default authRouter;