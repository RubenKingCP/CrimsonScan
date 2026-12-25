import { describe, expect, it } from "vitest";
import { AllowedHost } from "../../src/model/AllowedHost.js";
import { User } from "../../src/model/User.js";

// Test: src/model/User.ts (role) and src/model/AllowedHost.ts, without a database

describe("User role", () => {
    it("is user by default", () => {
        expect(new User({ name: "A", email: "a@example.com" }).role).toBe("user");
    });
    it("accepts only known roles", async () => {
        const check = (role: string) => new User({ name: "A", email: "a@example.com", role }).validate();
        await expect(check("admin")).resolves.toBeUndefined();
        await expect(check("superadmin")).rejects.toHaveProperty("errors.role");
    });
});

describe("AllowedHost", () => {
    it("stores the host in lowercase without spaces", () => {
        expect(new AllowedHost({ hostName: "  Shop.COM " }).hostName).toBe("shop.com");
    });
    it("needs a host", async () => {
        await expect(new AllowedHost({}).validate()).rejects.toHaveProperty("errors.hostName");
    });
});
