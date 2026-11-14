import { Router } from "express";
import { loginSchema, signupSchema } from "../validation/auth.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { User } from "../db/User.js";
import mongoose from "mongoose";
import { loginLimiter, signupLimiter } from "../middleware/rateLimit.js";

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

export default authRouter;