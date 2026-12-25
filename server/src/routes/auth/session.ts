import { Router } from "express";
import { signupLimiter, loginLimiter } from "../../middleware/rateLimit.js";
import { requireAuth } from "../../middleware/requireAuth.js";
import { destroySession, regenerateSession } from "../../utils/session.js";
import { hashPassword, verifyPassword } from "../../utils/password.js";
import { createToken } from "../../utils/token.js";
import { sendVerificationMail } from "../../utils/email.js";
import { User } from "../../model/User.js";
import { loginSchema, signupSchema } from "../../schemas/auth.js";
import { env } from "../../config/env.js";
import mongoose from "mongoose";

// Constants
const DUMMY_HASH = "$2b$12$jQvtZlXf69KTFf.o/CwmNe6cL/HYO2tFj4r1qeCAbOHtd8..rXz8a";
const INVALID_LOGIN = "Invalid email or password.";
const sessionRouter = Router();

sessionRouter.post("/signup", signupLimiter, async (req, res) => {
    // Safe request parse with zod
    const result = signupSchema.safeParse(req.body);

    if (!result.success) {
        return res.status(400).json({ error: result.error.issues[0]?.message });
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
            verificationTokenHash: tokenHash,
            verificationTokenExpiryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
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
            res.status(409).json({ error: "An account with this email already exists!" });
        } else
            throw error;
    }
})

sessionRouter.post("/login", loginLimiter, async (req, res) => {
    // Safe parse with zod
    const result = loginSchema.safeParse(req.body);

    if (!result.success) {
        return res.status(400).json({ error: result.error.issues[0]?.message });
    }

    // Get password form body
    const password = result.data.password;

    // Find user from database
    const user = await User.findOne({ email: result.data.email }).select("+passwordHash").exec();

    if (!user || !user.passwordHash) {
        // Dummy data verify password for secuirty bcrypt slow use
        await verifyPassword(password, DUMMY_HASH);
        return res.status(401).json({ error: INVALID_LOGIN });
    }

    // Get matching password status
    const passed = await verifyPassword(password, user.passwordHash);

    // Password check with no info
    if (!passed) {
        return res.status(401).json({ error: INVALID_LOGIN })
    }

    // Check if user is verified
    if (!user.emailVerified)
        return res.status(403).json({ error: "Please verify your email first." })
    // Regenerate session
    await regenerateSession(req);

    // St user id
    req.session.userId = user.id;

    // St user session version
    req.session.sessionVersion = user.sessionVersion;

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

sessionRouter.post("/logout", requireAuth, async (req, res) => {
    // Destroy session
    await destroySession(req);

    // Clear cookie
    res.clearCookie(env.COOKIE_NAME, {
        ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
    });
    return res.sendStatus(204);
})

sessionRouter.get("/me", requireAuth, async (req, res) => {
    // Get user id
    const userId = req.session.userId;

    // Get user session version
    const sessionVersion = req.session.sessionVersion;

    //keeps TS honest but already checked from requireAuth
    if (!userId) {
        return res.status(401).json({ error: "Please log in." });
    }

    // Find user in database based on userId
    const user = await User.findById(userId);

    // No user (deleted account or old session) → end the session and stop
    if (!user || user.sessionVersion !== sessionVersion) {
        await destroySession(req);                                   
        return res.status(401).json({ error: "Please log in." });  
    }

    // ← no more ?. : after the return above, TS knows user exists
    return res.status(200).json({
        user: {
            id: user.id,
            name: user.name,
            email: user.email,
            emailVerified: user.emailVerified,
            role: user.role,
        },
    });
});

export default sessionRouter;