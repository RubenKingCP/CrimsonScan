import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { User } from "../../../src/model/User.js";
import { sendVerificationMail } from "../../../src/utils/email.js";
import { clearDatabase, startTestApp, type TestApp } from "../../helpers/testApp.js";
import { PASSWORD, createUser, getCookie, lastMailToken } from "../../helpers/auth.js";

// Test: src/routes/auth/session.ts (/signup, /login, /logout, /me)

// No real emails: the mock keeps the token so the test can "click" the link
vi.mock("../../../src/utils/email.js", () => ({
    sendVerificationMail: vi.fn(async (): Promise<void> => {}),
    sendPasswordResetMail: vi.fn(async (): Promise<void> => {}),
}));

const COOKIE = process.env.COOKIE_NAME ?? "test.sid";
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

describe("POST /auth/signup", () => {
    it("creates an unverified user, hashes the password and sends a verification email", async () => {
        const res = await request(t.app)
            .post("/auth/signup")
            .send({ name: "Ann", email: "  Ann@Example.com ", password: PASSWORD });

        expect(res.status).toBe(201);
        // Only the public fields come back, the email is trimmed and lowercased
        expect(res.body.user).toEqual({
            id: expect.any(String),
            name: "Ann",
            email: "ann@example.com",
            emailVerified: false,
        });
        // Signup does not log in: no session cookie until the email is verified
        expect(getCookie(res, COOKIE)).toBeUndefined();

        const saved = await User.findOne({ email: "ann@example.com" }).select("+passwordHash +verificationTokenHash").exec();
        expect(saved?.passwordHash).toMatch(/^\$2[aby]\$12\$/); // bcrypt, cost 12
        expect(saved?.passwordHash).not.toContain(PASSWORD);
        // Only the hash of the token is stored, never the token itself
        const token = lastMailToken(vi.mocked(sendVerificationMail));
        expect(token).toMatch(/^[a-f0-9]{64}$/);
        expect(saved?.verificationTokenHash).not.toBe(token);
    });

    it("rejects a too short password with 400 and an error message", async () => {
        const res = await request(t.app)
            .post("/auth/signup")
            .send({ name: "Ann", email: "ann@example.com", password: "short" });

        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error: expect.any(String) });
        expect(await User.countDocuments()).toBe(0);
    });

    it("returns 409 for an email that already has an account, in any letter case", async () => {
        await createUser({ email: "ann@example.com" });

        const res = await request(t.app)
            .post("/auth/signup")
            .send({ name: "Ann", email: "ANN@example.com", password: PASSWORD });

        expect(res.status).toBe(409);
        expect(res.body).toEqual({ error: expect.any(String) });
    });
});

describe("POST /auth/login", () => {
    it("rejects an invalid body with 400", async () => {
        const res = await request(t.app).post("/auth/login").send({ email: "not-an-email" });
        expect(res.status).toBe(400);
    });

    it("gives the same 401 for a wrong password and for an unknown email (no account enumeration)", async () => {
        await createUser();

        const wrongPassword = await request(t.app)
            .post("/auth/login")
            .send({ email: "user@example.com", password: "wrong-password-123" });
        const unknownEmail = await request(t.app)
            .post("/auth/login")
            .send({ email: "nobody@example.com", password: PASSWORD });

        expect(wrongPassword.status).toBe(401);
        expect(unknownEmail.status).toBe(401);
        expect(wrongPassword.body).toEqual(unknownEmail.body);
        expect(getCookie(wrongPassword, COOKIE)).toBeUndefined();
    });

    it("returns 403 and no session for a correct password on an unverified account", async () => {
        await createUser({ verified: false });

        const res = await request(t.app)
            .post("/auth/login")
            .send({ email: "user@example.com", password: PASSWORD });

        expect(res.status).toBe(403);
        expect(getCookie(res, COOKIE)).toBeUndefined();
    });

    it("logs in a verified user, sets an httpOnly session cookie and updates lastLoginAt", async () => {
        const user = await createUser();

        const res = await request(t.app)
            .post("/auth/login")
            .send({ email: "user@example.com", password: PASSWORD });

        expect(res.status).toBe(200);
        expect(res.body.user).toEqual({ id: user.id, name: "Test User", email: "user@example.com", emailVerified: true });
        expect(res.body.user).not.toHaveProperty("passwordHash");

        const setCookie = String(res.headers["set-cookie"]);
        expect(setCookie).toContain(`${COOKIE}=`);
        expect(setCookie).toContain("HttpOnly");
        expect(setCookie).toContain("SameSite=Lax");

        const saved = await User.findById(user.id).exec();
        expect(saved?.lastLoginAt).toBeInstanceOf(Date);
    });

    it("gives a new session id after login (session fixation)", async () => {
        await createUser();
        const agent = request.agent(t.app);

        // Starting an OAuth flow creates a session before the user is logged in
        const before = await agent.get("/auth/google");
        const oldSid = getCookie(before, COOKIE);
        expect(oldSid).toBeDefined();

        const login = await agent.post("/auth/login").send({ email: "user@example.com", password: PASSWORD });
        const newSid = getCookie(login, COOKIE);

        expect(login.status).toBe(200);
        expect(newSid).toBeDefined();
        expect(newSid).not.toBe(oldSid);
    });
});

describe("GET /auth/me and POST /auth/logout", () => {
    it("returns 401 without a session", async () => {
        const res = await request(t.app).get("/auth/me");
        expect(res.status).toBe(401);
        expect(res.body).toEqual({ error: expect.any(String) });
    });

    it("returns the logged-in user, then 401 after logout", async () => {
        const user = await createUser();
        const agent = request.agent(t.app);
        await agent.post("/auth/login").send({ email: "user@example.com", password: PASSWORD }).expect(200);

        const me = await agent.get("/auth/me");
        expect(me.status).toBe(200);
        expect(me.body.user.id).toBe(user.id);

        const logout = await agent.post("/auth/logout");
        expect(logout.status).toBe(204);
        // The cookie is cleared (empty value, date in the past)
        expect(String(logout.headers["set-cookie"])).toMatch(new RegExp(`${COOKIE}=;.*Expires=Thu, 01 Jan 1970`));

        const after = await agent.get("/auth/me");
        expect(after.status).toBe(401);
    });

    it("returns 401 on logout without a session", async () => {
        const res = await request(t.app).post("/auth/logout");
        expect(res.status).toBe(401);
    });

    it("ends a session whose sessionVersion is old (password changed elsewhere)", async () => {
        const user = await createUser();
        const agent = request.agent(t.app);
        await agent.post("/auth/login").send({ email: "user@example.com", password: PASSWORD }).expect(200);

        // What reset-password does: every session made before this is now invalid
        await User.updateOne({ _id: user._id }, { $inc: { sessionVersion: 1 } }).exec();

        expect((await agent.get("/auth/me")).status).toBe(401);
    });

    it("ends the session of a deleted user", async () => {
        const user = await createUser();
        const agent = request.agent(t.app);
        await agent.post("/auth/login").send({ email: "user@example.com", password: PASSWORD }).expect(200);

        await User.deleteOne({ _id: user._id }).exec();

        expect((await agent.get("/auth/me")).status).toBe(401);
    });
});
