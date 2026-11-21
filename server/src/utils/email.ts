import { Resend } from "resend";
import { env } from "../config/env.js";

const resend = new Resend(env.RESEND_API_KEY);

export async function sendVerificationMail(email: string, token: string): Promise<void> {
    const link = `${env.CLIENT_URL}/verify-email/confirm?token=${token}`;

    const { data, error } = await resend.emails.send({
        from: env.MAIL_FROM,
        to: email,
        subject: "Verify your CrimsonScan email",
        text: [
            "Welcome to CrimsonScan!",
            "",
            "Verify your email by opening this link:",
            link,
            "",
            "This link expires in 24 hours.",
            "If you didn't create a CrimsonScan account, you can ignore this email.",
        ].join("\n"),
        html: `
            <p>Welcome to CrimsonScan!</p>
            <p><a href="${link}">Verify my email</a></p>
            <p>Or copy this link into your browser:<br>${link}</p>
            <p>This link expires in 24 hours.</p>
            <p>If you didn't create a CrimsonScan account, you can ignore this email.</p>
        `,
    });

    // The SDK does not throw on failure: it returns { error }. Throw it ourselves.
    if (error) {
        throw new Error(`Resend failed: ${error.name}: ${error.message}`);
    }

    console.log("Verification email sent:", data?.id); // temp
}

export async function sendPasswordResetMail(email: string, token: string): Promise<void> {
    const link = `${env.CLIENT_URL}/reset-password/confirm?token=${token}`;

    const { data, error } = await resend.emails.send({
        from: env.MAIL_FROM,
        to: email,
        subject: "Reset your CrimsonScan password",
        text: [
            "Reset your password for CrimsonScan by opening this link:",
            link,
            "",
            "This link expires in 1 hour.",
            "If you didn't request a password reset, you can ignore this email.",
        ].join("\n"),
        html: `
            <p>Reset your password for CrimsonScan by clicking the link below:</p>
            <p><a href="${link}">Reset Password</a></p>
            <p>Or copy this link into your browser:<br>${link}</p>
            <p>This link expires in 1 hour.</p>
            <p>If you didn't request a password reset, you can ignore this email.</p>
        `,
    });

    // The SDK does not throw on failure: it returns { error }. Throw it ourselves.
    if (error) {
        throw new Error(`Resend failed: ${error.name}: ${error.message}`);
    }

    console.log("Password reset email sent:", data?.id); // temp
}