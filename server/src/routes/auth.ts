import { Router } from "express";
import { loginSchema, signupSchema } from "../validation/auth.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { User } from "../db/User.js";
import mongoose from "mongoose";
import { loginLimiter, signupLimiter } from "../middleware/rateLimit.js";
import { destroySession, regenerateSession } from "../utils/session.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { env } from "../config/env.js";

const authRouter = Router();
const DUMMY_HASH = "$2b$12$jQvtZlXf69KTFf.o/CwmNe6cL/HYO2tFj4r1qeCAbOHtd8..rXz8a"
const INVALID_LOGIN = "Invalid email or password."

authRouter.post("/signup", signupLimiter, async (req, res) => {
    // Safe request parse with zod
    const result = signupSchema.safeParse(req.body);

    if (!result.success) {
        return res.status(400).json({ message: result.error.issues[0]?.message });
    }

    try {
        // Hash user password
        const hashedPass = await hashPassword(result.data.password);

        // Save user info + hashed password
        const user = await User.create({
            name: result.data.name,
            email: result.data.email,
            passwordHash: hashedPass
        })

        // Rreturn required user info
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
    return res.status(204).json({message: "Logged out successfully!"});
})
export default authRouter;