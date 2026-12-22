import { describe, expect, it } from "vitest";
import type { Request } from "express";
import { consumeOAuth, createCodeChallenge } from "../../src/utils/oauth.js";

// Test: src/utils/oauth.ts

// consumeOAuth only touches req.session, so a small fake request is enough
function fakeReq(): Request {
    return {
        session: { oauth: { google: { state: "abc", codeVerifier: "ver" } } },
    } as unknown as Request;
}

describe("createCodeChallenge", () => {
    it("matches the example from RFC 7636 (appendix B)", () => {
        expect(createCodeChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"))
            .toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    });
});

describe("consumeOAuth", () => {
    it("returns the verifier when the state matches", () => {
        expect(consumeOAuth(fakeReq(), "google", "abc")).toEqual({ codeVerifier: "ver" });
    });
    it("returns null when the state is wrong", () => {
        expect(consumeOAuth(fakeReq(), "google", "wrong")).toBeNull();
    });
    it("returns null when the state is not a string", () => {
        // ?state=abc&state=abc arrives as an array
        expect(consumeOAuth(fakeReq(), "google", ["abc", "abc"])).toBeNull();
        expect(consumeOAuth(fakeReq(), "google", undefined)).toBeNull();
    });
    it("returns null when no flow was started", () => {
        const req = { session: {} } as unknown as Request;
        expect(consumeOAuth(req, "google", "abc")).toBeNull();
    });
    it("returns null the second time the same state is used", () => {
        const req = fakeReq();
        expect(consumeOAuth(req, "google", "abc")).not.toBeNull();
        expect(consumeOAuth(req, "google", "abc")).toBeNull();
    });
    it("removes the entry even when the state is wrong", () => {
        const req = fakeReq();
        consumeOAuth(req, "google", "wrong");
        expect(req.session.oauth?.google).toBeUndefined();
    });
});
