import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { startTestApp, type TestApp } from "../../helpers/testApp.js";
import { PASSWORD, createUser } from "../../helpers/auth.js";

// Test: loginLimiter in src/middleware/rateLimit.ts, through the real /auth/login route
// Its own file, so the limiter's in-memory counter starts at zero and other tests never hit 429

vi.mock("../../../src/utils/email.js", () => ({
    sendVerificationMail: vi.fn(async (): Promise<void> => {}),
    sendPasswordResetMail: vi.fn(async (): Promise<void> => {}),
}));

let t: TestApp;

beforeAll(async () => {
    t = await startTestApp();
    await createUser();
});
afterAll(async () => {
    await t.stop();
});

describe("loginLimiter", () => {
    it("does not count successful logins", async () => {
        for (let i = 0; i < 11; i++) {
            await request(t.app).post("/auth/login").send({ email: "user@example.com", password: PASSWORD }).expect(200);
        }
    });

    it("blocks the 11th failed login in the window with 429 and an error message, even with the right password", async () => {
        for (let i = 0; i < 10; i++) {
            await request(t.app).post("/auth/login").send({ email: "user@example.com", password: "wrong-password-123" }).expect(401);
        }

        const blocked = await request(t.app).post("/auth/login").send({ email: "user@example.com", password: PASSWORD });
        expect(blocked.status).toBe(429);
        expect(blocked.body).toEqual({ error: expect.any(String) });
        // draft-8 headers tell the client when it may try again
        expect(blocked.headers["ratelimit-policy"]).toBeDefined();
    });
});
