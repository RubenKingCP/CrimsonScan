import { Router } from "express";
import { tokenSchema } from "../../schemas/auth.js";
import { resendLimiter } from "../../middleware/rateLimit.js";
import { createToken } from "../../utils/token.js";
import { sendVerificationMail } from "../../utils/email.js";
import { User } from "../../db/User.js";
import { hashToken } from "../../utils/token.js";
import { emailSchema } from "../../schemas/auth.js";

const RESEND_MESSAGE = "If account exists and not verified, we sent an email!";



const verificationRouter = Router();

verificationRouter.post("/verify-email", async (req, res) => {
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




verificationRouter.post("/resend-verification", resendLimiter, async (req, res) => {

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

export default verificationRouter;