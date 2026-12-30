import { beforeEach, describe, expect, it, vi } from "vitest";
import { AllowedHost } from "../../src/model/AllowedHost.js";
import { isTargetAllowed } from "../../src/utils/allowlist.js";

// Test: isTargetAllowed in src/utils/allowlist.ts (the database is faked)

const envHosts: ReadonlySet<string> = new Set(["demo.owasp-juice.shop"]);
const exists = vi.spyOn(AllowedHost, "exists");

/** Makes the next AllowedHost.exists() find (or not find) a document. */
function dbAnswers(found: boolean): void {
    exists.mockResolvedValueOnce((found ? { _id: "1" } : null) as never);
}

beforeEach(() => {
    exists.mockReset();
});

describe("isTargetAllowed", () => {
    it("allows an env host without asking the database", async () => {
        expect(await isTargetAllowed("https://demo.owasp-juice.shop/x", envHosts)).toBe(true);
        expect(exists).not.toHaveBeenCalled();
    });

    it("allows a host stored in the database, looked up normalized", async () => {
        dbAnswers(true);
        expect(await isTargetAllowed("https://Shop.COM./cart", envHosts)).toBe(true);
        expect(exists).toHaveBeenCalledWith({ hostname: "shop.com" });
    });

    it("rejects a host that is on neither list", async () => {
        dbAnswers(false);
        expect(await isTargetAllowed("https://evil.com", envHosts)).toBe(false);
    });
});
