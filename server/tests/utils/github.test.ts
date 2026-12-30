import { afterEach, describe, expect, it, vi } from "vitest";
import type { Request } from "express";
import { buildGithubAuthorizeUrl, exchangeCodeForToken } from "../../src/utils/github.js";
import { consumeOAuth } from "../../src/utils/oauth.js";

// Test: src/utils/github.ts (PKCE parts) and the github entry of utils/oauth.ts

// Replaces the User model, so no database is needed
vi.mock("../../src/model/User.js", () => ({
    User: { findOne: vi.fn(), create: vi.fn() },
}));

// Makes fetch answer with this JSON body, without calling GitHub
function mockFetchJson(body: object, status = 200) {
    return vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
    );
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe("buildGithubAuthorizeUrl", () => {
    it("sends state and an S256 code challenge", () => {
        const url = new URL(buildGithubAuthorizeUrl("st&ate", "chal"));
        expect(url.origin + url.pathname).toBe("https://github.com/login/oauth/authorize");
        // URLSearchParams encodes values, so "&" cannot inject a new parameter
        expect(url.searchParams.get("state")).toBe("st&ate");
        expect(url.searchParams.get("code_challenge")).toBe("chal");
        expect(url.searchParams.get("code_challenge_method")).toBe("S256");
        expect(url.searchParams.get("scope")).toBe("user:email");
    });
});

describe("exchangeCodeForToken", () => {
    it("sends the code verifier and returns the access token", async () => {
        const fetchMock = mockFetchJson({ access_token: "gho_abc" });
        await expect(exchangeCodeForToken("code1", "verifier1")).resolves.toBe("gho_abc");

        const init = fetchMock.mock.calls[0]?.[1];
        const body: unknown = JSON.parse(String(init?.body));
        expect(body).toMatchObject({ code: "code1", code_verifier: "verifier1" });
    });
    it("throws when GitHub answers 200 with an error instead of a token", async () => {
        // This is what GitHub returns for a wrong code_verifier
        mockFetchJson({ error: "bad_verification_code" });
        await expect(exchangeCodeForToken("code1", "wrong")).rejects.toThrow();
    });
    it("throws on a non-2xx answer", async () => {
        mockFetchJson({}, 500);
        await expect(exchangeCodeForToken("code1", "verifier1")).rejects.toThrow("HTTP 500");
    });
});

describe("consumeOAuth with two providers", () => {
    it("keeps the google flow when the github one is used", () => {
        const req = {
            session: {
                oauth: {
                    google: { state: "g", codeVerifier: "gv" },
                    github: { state: "h", codeVerifier: "hv" },
                },
            },
        } as unknown as Request;
        expect(consumeOAuth(req, "github", "h")).toEqual({ codeVerifier: "hv" });
        expect(req.session.oauth?.google).toEqual({ state: "g", codeVerifier: "gv" });
    });
});
