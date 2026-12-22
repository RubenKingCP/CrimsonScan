import { describe, expect, it } from "vitest";
import { createToken, hashToken } from "../../src/utils/token.js";

// Test: src/utils/token.ts

describe("hashToken", () => {
    it("gives the same hash for the same input", () => {
        expect(hashToken("abc")).toBe(hashToken("abc"));
    });
    it("gives different hashes for different inputs", () => {
        expect(hashToken("abc")).not.toBe(hashToken("abd"));
    });
});

describe("createToken", () => {
    it("returns a token of 64 hex characters", () => {
        expect(createToken().token).toMatch(/^[a-f0-9]{64}$/);
    });
    it("returns the hash that matches the token", () => {
        const { token, tokenHash } = createToken();
        expect(tokenHash).toBe(hashToken(token));
        expect(tokenHash).not.toBe(token);
    });
    it("returns a different token every time", () => {
        expect(createToken().token).not.toBe(createToken().token);
    });
});
