import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { User } from "../../../src/model/User.js";
import { sendVerificationMail } from "../../../src/utils/email.js";
import { clearDatabase, startTestApp, type TestApp } from "../../helpers/testApp.js";
import { PASSWORD, createUser, lastMailToken } from "../../helpers/auth.js";

// Test: src/routes/auth/verification.ts (/verify-email, /resend-verification)

vi.mock("../../../src/utils/email.js", () => ({
    sendVerificationMail: vi.fn(async (): Promise<void> => {}),
    sendPasswordResetMail: vi.fn(async (): Promise<void> => {}),
}));

const RESEND_MESSAGE = "If account exists and not verified, we sent an email!";
let t: TestApp;

beforeAll(async () => {
    t = await startTestApp();
});
afterAll(async () => {
    await t.stop();
});
beforeEach(async () => {
    await clearDatabase();
    vi.clearAllMocks();
});

/** Signs up through the API and returns the token from the "email". */
async function signUp(email: string): Promise<string> {
    await request(t.app).post("/auth/signup").send({ name: "Ann", email, password: PASSWORD }).expect(201);
    return lastMailToken(vi.mocked(sendVerificationMail));
}

describe("POST /auth/verify-email", () => {
    it("verifies the account once, then the same link stops working", async () => {
        const token = await signUp("ann@example.com");

        const first = await request(t.app).post("/auth/verify-email").send({ token });
        expect(first.status).toBe(200);

        const saved = await User.findOne({ email: "ann@example.com" }).select("+verificationTokenHash").exec();
        expect(saved?.emailVerified).toBe(true);
        expect(saved?.verificationTokenHash).toBeNull();

        const second = await request(t.app).post("/auth/verify-email").send({ token });
        expect(second.status).toBe(400);

        // And now login works
        const login = await request(t.app).post("/auth/login").send({ email: "ann@example.com", password: PASSWORD });
        expect(login.status).toBe(200);
    });

    it("rejects a token that is not 64 hex characters", async () => {
        const res = await request(t.app).post("/auth/verify-email").send({ token: "abc" });
        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error: "Invalid or expired link." });
    });

    it("rejects a well-formed token that no user has", async () => {
        const res = await request(t.app).post("/auth/verify-email").send({ token: "a".repeat(64) });
        expect(res.status).toBe(400);
    });

    it("rejects an expired token", async () => {
        const token = await signUp("ann@example.com");
        await User.updateOne({ email: "ann@example.com" }, { verificationTokenExpiryDate: new Date(Date.now() - 1000) }).exec();

        const res = await request(t.app).post("/auth/verify-email").send({ token });
        expect(res.status).toBe(400);
        expect((await User.findOne({ email: "ann@example.com" }).exec())?.emailVerified).toBe(false);
    });
});

// resendLimiter allows 5 calls per window and these tests use exactly 5: add a new one in another file
describe("POST /auth/resend-verification", () => {
    it("gives the same answer for unknown, verified and unverified emails (no account enumeration)", async () => {
        await createUser({ email: "verified@example.com", verified: true });
        await createUser({ email: "pending@example.com", verified: false });

        const answers = await Promise.all(
            ["nobody@example.com", "verified@example.com", "pending@example.com"].map((email) =>
                request(t.app).post("/auth/resend-verification").send({ email }),
            ),
        );

        for (const res of answers) {
            expect(res.status).toBe(200);
            expect(res.body).toEqual({ message: RESEND_MESSAGE });
        }
        // But only the unverified account really gets an email
        expect(vi.mocked(sendVerificationMail)).toHaveBeenCalledTimes(1);
        expect(vi.mocked(sendVerificationMail)).toHaveBeenCalledWith("pending@example.com", expect.any(String));
    });

    it("replaces the old token: the new link works and the old one does not", async () => {
        const oldToken = await signUp("ann@example.com");

        await request(t.app).post("/auth/resend-verification").send({ email: "ann@example.com" }).expect(200);
        const newToken = lastMailToken(vi.mocked(sendVerificationMail));
        expect(newToken).not.toBe(oldToken);

        expect((await request(t.app).post("/auth/verify-email").send({ token: oldToken })).status).toBe(400);
        expect((await request(t.app).post("/auth/verify-email").send({ token: newToken })).status).toBe(200);
    });

    it("still answers 200 when the email provider fails", async () => {
        await createUser({ email: "pending@example.com", verified: false });
        vi.mocked(sendVerificationMail).mockRejectedValueOnce(new Error("Resend down"));
        vi.spyOn(console, "error").mockImplementationOnce(() => {});

        const res = await request(t.app).post("/auth/resend-verification").send({ email: "pending@example.com" });
        expect(res.status).toBe(200);
    });
});
