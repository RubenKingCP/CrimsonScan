import { env } from "../config/env.js"

export async function sendVerificationMail(email: string, token: string) : Promise<void> {
    console.log(`Token Generated: ${env.CLIENT_URL}/verify-email/confirm?token=${token}`)
}