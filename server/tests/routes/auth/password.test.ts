import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { User } from "../../../src/model/User.js";
import { sendPasswordResetMail } from "../../../src/utils/email.js";
import { clearDatabase, startTestApp, type TestApp } from "../../helpers/testApp.js";
import { PASSWORD, createUser, giveResetToken, lastMailToken } from "../../helpers/auth.js";

// Test: src/routes/auth/password.ts (/forgot-password, /reset-password)

vi.mock("../../../src/utils/email.js", () => ({
    sendVerificationMail: vi.fn(async (): Promise<void> => {}),
    sendPasswordResetMail: vi.fn(async (): Promise<void> => {}),
}));

const RESET_MESSAGE = "If account exists, we sent an email with a reset link!";
const NEW_PASSWORD = "a-brand-new-password" as const;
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

describe("POST /auth/forgot-password", () => {
    it("gives the same answer for known and unknown emails, but only emails the known one", async () => {
        await createUser();

        const known = await request(t.app).post("/auth/forgot-password").send({ email: "user@example.com" });
        const unknown = await request(t.app).post("/auth/forgot-password").send({ email: "nobody@example.com" });

        expect(known.status).toBe(200);
        expect(unknown.status).toBe(200);
        expect(known.body).toEqual({ message: RESET_MESSAGE });
        expect(unknown.body).toEqual(known.body);
        expect(vi.mocked(sendPasswordResetMail)).toHaveBeenCalledTimes(1);
    });

    it("rejects an invalid email with 400", async () => {
        const res = await request(t.app).post("/auth/forgot-password").send({ email: "nope" });
        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error: expect.any(String) });
    });
});

describe("POST /auth/reset-password", () => {
    it("sets the new password, so only the new one logs in", async () => {
        await createUser();
        await request(t.app).post("/auth/forgot-password").send({ email: "user@example.com" }).expect(200);
        const token = lastMailToken(vi.mocked(sendPasswordResetMail));

        const res = await request(t.app).post("/auth/reset-password").send({ token, newPassword: NEW_PASSWORD });
        expect(res.status).toBe(200);

        const oldLogin = await request(t.app).post("/auth/login").send({ email: "user@example.com", password: PASSWORD });
        const newLogin = await request(t.app).post("/auth/login").send({ email: "user@example.com", password: NEW_PASSWORD });
        expect(oldLogin.status).toBe(401);
        expect(newLogin.status).toBe(200);
    });

    it("logs out sessions that were open before the reset", async () => {
        const user = await createUser();
        const agent = request.agent(t.app);
        await agent.post("/auth/login").send({ email: "user@example.com", password: PASSWORD }).expect(200);
        const token = await giveResetToken(user, 60_000);

        await request(t.app).post("/auth/reset-password").send({ token, newPassword: NEW_PASSWORD }).expect(200);

        expect((await agent.get("/auth/me")).status).toBe(401);
    });

    it("works only once per token", async () => {
        const user = await createUser();
        const token = await giveResetToken(user, 60_000);

        await request(t.app).post("/auth/reset-password").send({ token, newPassword: NEW_PASSWORD }).expect(200);
        const again = await request(t.app).post("/auth/reset-password").send({ token, newPassword: "yet-another-password" });

        expect(again.status).toBe(400);
        expect(again.body).toEqual({ error: "Invalid or expired link." });
    });

    it("rejects an expired token and keeps the old password", async () => {
        const user = await createUser();
        const token = await giveResetToken(user, -1000);

        const res = await request(t.app).post("/auth/reset-password").send({ token, newPassword: NEW_PASSWORD });
        expect(res.status).toBe(400);

        const login = await request(t.app).post("/auth/login").send({ email: "user@example.com", password: PASSWORD });
        expect(login.status).toBe(200);
    });

    it("rejects a too short new password with 400", async () => {
        const user = await createUser();
        const token = await giveResetToken(user, 60_000);

        const res = await request(t.app).post("/auth/reset-password").send({ token, newPassword: "short" });
        expect(res.status).toBe(400);
        // The token was not used up by the failed attempt
        const saved = await User.findById(user.id).select("+resetTokenHash").exec();
        expect(saved?.resetTokenHash).toBeTruthy();
    });
});
