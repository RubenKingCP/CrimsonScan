import { describe, expect, it } from "vitest";
import { addAllowedHostSchema } from "../../src/schemas/allowlist.js";

// Test: src/schemas/allowlist.ts

describe("addAllowedHostSchema", () => {
    it("normalizes case, spaces and a trailing dot", () => {
        const result = addAllowedHostSchema.parse({ hostname: "  Demo.OWASP-Juice.Shop. " });
        expect(result.hostname).toBe("demo.owasp-juice.shop");
    });

    it.each([
        "https://shop.com",
        "shop.com/path",
        "shop.com:8080",
        "*.shop.com",
        "user@shop.com",
        "localhost",
        "",
    ])("rejects %j", (hostname: string) => {
        expect(addAllowedHostSchema.safeParse({ hostname }).success).toBe(false);
    });

    it("rejects extra keys such as addedBy", () => {
        const body = { hostname: "shop.com", addedBy: "abc" };
        expect(addAllowedHostSchema.safeParse(body).success).toBe(false);
    });
});
