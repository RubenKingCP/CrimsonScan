import { describe, it, expect } from "vitest";
import { isHostAllowed } from "../../src/utils/allowlist.js";

// Test: src/utils/allowlist.ts

const allowed: ReadonlySet<string> = new Set(["demo.owasp-juice.shop"]);

describe("isHostAllowed", () => {
    it("allows a listed host with a path and query", () => {
        expect(isHostAllowed("https://demo.owasp-juice.shop/search?q=1", allowed)).toBe(true);
    });

    it("ignores uppercase in the host", () => {
        expect(isHostAllowed("https://DEMO.OWASP-Juice.shop/", allowed)).toBe(true);
    });

    it("ignores a trailing dot on the host", () => {
        expect(isHostAllowed("https://demo.owasp-juice.shop./cart", allowed)).toBe(true);
    });

    it("rejects a host that only starts with a listed one", () => {
        expect(isHostAllowed("https://demo.owasp-juice.shop.evil.com/", allowed)).toBe(false);
    });

    // Everything before the @ is the username, the real host is evil.com
    it("rejects a listed host used as the username", () => {
        expect(isHostAllowed("https://demo.owasp-juice.shop@evil.com/", allowed)).toBe(false);
    });

    it("rejects everything when the allowlist is empty", () => {
        expect(isHostAllowed("https://demo.owasp-juice.shop/", new Set<string>())).toBe(false);
    });
});
