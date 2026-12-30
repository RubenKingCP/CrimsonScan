import type { Mock } from "vitest";
import type { Response } from "supertest";
import { User, type UserDoc } from "../../src/model/User.js";
import { hashPassword } from "../../src/utils/password.js";
import { createToken } from "../../src/utils/token.js";

// Helpers shared by the auth route tests

/** A password that passes signupSchema (10 to 72 characters). */
export const PASSWORD = "correct-horse-battery" as const;

/** Options for {@link createUser}. */
export interface CreateUserOptions {
    readonly email?: string;
    readonly verified?: boolean;
}

/**
 * Saves a user with a real bcrypt hash of {@link PASSWORD} straight into the database,
 * so a test can log in without going through signup and email verification.
 *
 * @param options - Email (default "user@example.com") and whether it is verified (default true).
 * @returns The saved user document.
 * @example
 * const user = await createUser({ verified: false });
 */
export async function createUser(options: CreateUserOptions = {}): Promise<UserDoc> {
    return User.create({
        name: "Test User",
        email: options.email ?? "user@example.com",
        passwordHash: await hashPassword(PASSWORD),
        emailVerified: options.verified ?? true,
    });
}

/**
 * Gives a user a fresh password-reset token, the same way /auth/forgot-password does.
 *
 * @param user - The user to update.
 * @param expiresInMs - Time until the token expires; negative for an expired one.
 * @returns The raw token, as the email link would carry it.
 * @example
 * const token = await giveResetToken(user, 60_000);
 */
export async function giveResetToken(user: UserDoc, expiresInMs: number): Promise<string> {
    const { token, tokenHash } = createToken();
    user.resetTokenHash = tokenHash;
    user.resetTokenExpiryDate = new Date(Date.now() + expiresInMs);
    await user.save();
    return token;
}

/**
 * Reads the token from the last call to a mocked mail function `(email, token) => Promise<void>`.
 *
 * @param mailFn - The mocked sendVerificationMail or sendPasswordResetMail.
 * @returns The raw token that the email would have contained.
 * @throws If the mock was never called.
 * @example
 * const token = lastMailToken(vi.mocked(sendVerificationMail));
 */
export function lastMailToken(mailFn: Mock<(email: string, token: string) => Promise<void>>): string {
    const call = mailFn.mock.calls.at(-1);
    if (!call) throw new Error("No email was sent");
    return call[1];
}

/**
 * Gets the value of a cookie from a response's Set-Cookie headers.
 *
 * @param res - The supertest response.
 * @param name - The cookie name, such as "test.sid".
 * @returns The cookie value, or undefined if the response did not set it.
 * @example
 * const sid = getCookie(res, "test.sid");
 */
export function getCookie(res: Response, name: string): string | undefined {
    const header: unknown = res.headers["set-cookie"];
    const cookies: readonly string[] = Array.isArray(header) ? header.filter((h): h is string => typeof h === "string") : [];
    const match = cookies.find((c) => c.startsWith(`${name}=`));
    return match?.split(";")[0]?.slice(name.length + 1);
}
