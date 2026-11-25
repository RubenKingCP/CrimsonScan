import { Router } from "express";
import { emailSchema, passwordResetSchema } from "../../schemas/auth.js";
import { User } from "../../model/User.js";
import { createToken, hashToken } from "../../utils/token.js";
import { forgotLimiter, resetLimiter } from "../../middleware/rateLimit.js";
import { sendPasswordResetMail } from "../../utils/email.js";
import { hashPassword } from "../../utils/password.js";

const passwordRouter = Router();
const RESET_MESSAGE = "If account exists, we sent an email with a reset link!";

passwordRouter.post("/forgot-password", forgotLimiter, async (req, res) => {
    // Parse request body with zod
    const result = emailSchema.safeParse(req.body);

    if (!result.success) {
        return res.status(400).json({ message: result.error.issues[0]?.message });
    }

    // Find user with matching emaila
    const user = await User.findOne({ email: result.data.email });
    if (!user) {
        return res.status(200).json({ message: RESET_MESSAGE });
    }

    // Create hash token for password reset and set expiry date
    const { token, tokenHash } = createToken();
    user.resetTokenHash = tokenHash;
    user.resetTokenExpiryDate = new Date(Date.now() + 3600000); // 1 hour
    await user.save();

    try {
        await sendPasswordResetMail(user.email, token);
    } catch (error) {
        console.error("Failed to send password reset email:", error);
    }
    return res.status(200).json({ message: RESET_MESSAGE });

});

passwordRouter.post("/reset-password", resetLimiter, async (req, res) => {
    // Parse request body with zod
    const result = passwordResetSchema.safeParse(req.body);

    // Check if parsing was successful
    if (!result.success) {
        return res.status(400).json({ message: result.error.issues[0]?.message });
    }

    // Hash the token
    const hashedToken = hashToken(result.data.token);

    // Find user with matching hashed token and check if token is not expired
    const user = await User.findOne({
        resetTokenHash: hashedToken,
        resetTokenExpiryDate: { $gt: new Date() }
    }).exec();

    // If no user is found, return an error
    if (!user) {
        return res.status(400).json({ message: "Invalid or expired link." });
    }

    // Update the user's password and clear the reset token and expiry date
    user.passwordHash = await hashPassword(result.data.newPassword);
    user.resetTokenHash = null;
    user.resetTokenExpiryDate = null;
    user.sessionVersion += 1; // Invalidate all existing sessions
    await user.save();

    return res.status(200).json({ message: "Password reset successfully." });
});

export default passwordRouter;