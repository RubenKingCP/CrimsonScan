import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { startTestApp, type TestApp } from "../../helpers/testApp.js";

// Test: the parts of src/routes/auth/google.ts and github.ts that run without calling Google or GitHub

vi.mock("../../../src/utils/email.js", () => ({
    sendVerificationMail: vi.fn(async (): Promise<void> => {}),
    sendPasswordResetMail: vi.fn(async (): Promise<void> => {}),
}));

const CLIENT_URL = process.env.CLIENT_URL ?? "http://localhost:3000";
let t: TestApp;

beforeAll(async () => {
    t = await startTestApp();
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterAll(async () => {
    await t.stop();
});

describe("GET /auth/google", () => {
    it("redirects to Google with a state and an S256 PKCE challenge, but never the verifier", async () => {
        const res = await request(t.app).get("/auth/google");
        expect(res.status).toBe(302);

        const url = new URL(res.headers.location ?? "");
        expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
        expect(url.searchParams.get("state")).toMatch(/^[\w-]{43}$/);
        expect(url.searchParams.get("code_challenge")).toMatch(/^[\w-]{43}$/);
        expect(url.searchParams.get("code_challenge_method")).toBe("S256");
        expect(url.searchParams.has("code_verifier")).toBe(false);
    });
});

describe("GET /auth/google/callback", () => {
    it("sends the user back to login when no flow was started", async () => {
        const res = await request(t.app).get("/auth/google/callback?code=x&state=y");
        expect(res.status).toBe(302);
        expect(res.headers.location).toBe(`${CLIENT_URL}/login?error=oauth_failed`);
    });

    it("rejects a wrong state (CSRF) and does not accept the right one afterwards", async () => {
        const agent = request.agent(t.app);
        const start = await agent.get("/auth/google");
        const state = new URL(start.headers.location ?? "").searchParams.get("state") ?? "";

        const wrong = await agent.get("/auth/google/callback?code=x&state=wrong");
        expect(wrong.headers.location).toBe(`${CLIENT_URL}/login?error=oauth_failed`);

        // The state is single use: the failed try already removed it from the session
        const late = await agent.get(`/auth/google/callback?code=x&state=${state}`);
        expect(late.headers.location).toBe(`${CLIENT_URL}/login?error=oauth_failed`);
    });

    it("maps a cancelled consent (?error=access_denied) to oauth_cancelled", async () => {
        const agent = request.agent(t.app);
        const start = await agent.get("/auth/google");
        const state = new URL(start.headers.location ?? "").searchParams.get("state") ?? "";

        const res = await agent.get(`/auth/google/callback?error=access_denied&state=${state}`);
        expect(res.headers.location).toBe(`${CLIENT_URL}/login?error=oauth_cancelled`);
    });
});

describe("GitHub OAuth", () => {
    it("redirects to GitHub with a state", async () => {
        const res = await request(t.app).get("/auth/github");
        expect(res.status).toBe(302);
        const url = new URL(res.headers.location ?? "");
        expect(url.origin + url.pathname).toBe("https://github.com/login/oauth/authorize");
        expect(url.searchParams.get("state")).toMatch(/^[a-f0-9]{64}$/);
    });

    it("sends the user back to login when the state does not match", async () => {
        const agent = request.agent(t.app);
        await agent.get("/auth/github");
        const res = await agent.get("/auth/github/callback?code=x&state=wrong");
        expect(res.headers.location).toBe(`${CLIENT_URL}/login?error=oauth_failed`);
    });
});
