import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createCodeChallenge } from "../../src/utils/oauth.js";

// Test: src/routes/auth/github.ts (GitHub, the session store and the database are faked)

const TOKEN_URL = "https://github.com/login/oauth/access_token";
const LOGIN_URL = "http://localhost:3000/login";

const user = { id: "user-1", sessionVersion: 3, lastLoginAt: undefined, save: vi.fn() };

vi.mock("../../src/utils/github.js", async (importActual) => ({
    ...(await importActual<typeof import("../../src/utils/github.js")>()),
    findOrCreateGithubUser: vi.fn(async () => user),
}));

const { default: githubRouter } = await import("../../src/routes/auth/github.js");

type FakeSession = Record<string, unknown>;

const realFetch = globalThis.fetch;
const githubFetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

let server: Server;
let session: FakeSession;
let saveError: Error | null;

/** A session with only the methods the route uses. */
function newSession(): FakeSession {
    return {
        save: (cb: (err: Error | null) => void): void => cb(saveError),
        regenerate: (cb: (err: Error | null) => void): void => {
            session = newSession();
            cb(null);
        },
    };
}

/** Calls the router and returns where it redirects. */
async function visit(path: string): Promise<URL> {
    const { port } = server.address() as AddressInfo;
    const res = await realFetch(`http://127.0.0.1:${port}${path}`, { redirect: "manual" });
    return new URL(res.headers.get("location") ?? "missing:location");
}

/** Bodies of the token requests sent to GitHub. */
function tokenRequests(): Record<string, string>[] {
    return githubFetch.mock.calls
        .filter(([url]) => url === TOKEN_URL)
        .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, string>);
}

beforeAll(async () => {
    const app = express();
    app.use((req, _res, next) => {
        // A getter, because regenerate() swaps the session
        Object.defineProperty(req, "session", { get: () => session });
        next();
    });
    app.use(githubRouter);
    await new Promise<void>((resolve) => {
        server = app.listen(0, "127.0.0.1", () => resolve());
    });
});

afterAll(() => {
    server.close();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

beforeEach(() => {
    saveError = null;
    session = newSession();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", githubFetch);
    githubFetch.mockReset();
    githubFetch.mockImplementation(async (url) => {
        if (url === TOKEN_URL) return Response.json({ access_token: "gh-token" });
        if (url.endsWith("/user/emails")) {
            return Response.json([{ email: "a@example.com", primary: true, verified: true }]);
        }
        return Response.json({ id: 1, login: "a", name: "A", avatar_url: "" });
    });
});

describe("GET /github", () => {
    it("sends the PKCE challenge, never the verifier", async () => {
        const url = await visit("/github");
        const { github } = session["oauth"] as { github: { state: string; codeVerifier: string } };

        expect(url.origin + url.pathname).toBe("https://github.com/login/oauth/authorize");
        expect(url.searchParams.get("state")).toBe(github.state);
        expect(url.searchParams.get("scope")).toBe("user:email");
        expect(url.searchParams.get("code_challenge_method")).toBe("S256");
        expect(url.searchParams.get("code_challenge")).toBe(createCodeChallenge(github.codeVerifier));
        expect(url.href).not.toContain(github.codeVerifier);
    });

    it("goes back to login when the session cannot be saved", async () => {
        saveError = new Error("store down");
        expect((await visit("/github")).href).toBe(`${LOGIN_URL}?error=oauth_failed`);
    });
});

describe("GET /github/callback", () => {
    it("logs in and sends the verifier that matches the challenge", async () => {
        const start = await visit("/github");
        const end = await visit(`/github/callback?code=abc&state=${start.searchParams.get("state")}`);

        expect(end.href).toBe("http://localhost:3000/dashboard");
        expect(session["userId"]).toBe("user-1");
        expect(session["sessionVersion"]).toBe(3);

        const [body] = tokenRequests();
        expect(body?.["code"]).toBe("abc");
        expect(createCodeChallenge(body?.["code_verifier"] ?? "")).toBe(start.searchParams.get("code_challenge"));
    });

    it.each(["?code=abc&state=wrong", "?code=abc"])("rejects a wrong or missing state (%s)", async (query) => {
        await visit("/github");
        expect((await visit(`/github/callback${query}`)).href).toBe(`${LOGIN_URL}?error=oauth_failed`);
        expect(tokenRequests()).toHaveLength(0);
    });

    it("rejects a state that was already used", async () => {
        const state = (await visit("/github")).searchParams.get("state");
        await visit(`/github/callback?code=abc&state=${state}`);
        const again = await visit(`/github/callback?code=abc&state=${state}`);

        expect(again.href).toBe(`${LOGIN_URL}?error=oauth_failed`);
        expect(tokenRequests()).toHaveLength(1);
    });

    it("reports a cancelled login", async () => {
        const state = (await visit("/github")).searchParams.get("state");
        const end = await visit(`/github/callback?error=access_denied&state=${state}`);

        expect(end.href).toBe(`${LOGIN_URL}?error=oauth_cancelled`);
        expect(tokenRequests()).toHaveLength(0);
    });

    it("does not log in when GitHub rejects the code", async () => {
        // GitHub answers 200 even when the exchange fails
        githubFetch.mockImplementation(async () => Response.json({ error: "bad_verification_code" }));
        const state = (await visit("/github")).searchParams.get("state");
        const end = await visit(`/github/callback?code=abc&state=${state}`);

        expect(end.href).toBe(`${LOGIN_URL}?error=oauth_failed`);
        expect(session["userId"]).toBeUndefined();
    });
});
