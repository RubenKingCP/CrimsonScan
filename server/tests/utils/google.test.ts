import { beforeEach, describe, it, vi, expect } from "vitest";
import { OAuth2Client } from "google-auth-library";
import { User, type UserDoc } from "../../src/model/User.js"
import { findOrCreateGoogleUser, verifyGoogleIdToken } from "../../src/utils/google.js"

// Test: src/utils/google.ts

// Replaces the User model, so no database is needed
vi.mock("../../src/model/User.js", () => ({
    User: { findOne: vi.fn(), create: vi.fn() },
}));


// Helpers
// A fake user with only the fields a test needs
function fakeUser(fields: Partial<UserDoc>): UserDoc {
    return fields as UserDoc;
}

// Makes Google's library answer with this payload, without calling Google
function mockGooglePayload(payload: object | undefined) {
    return vi.spyOn(OAuth2Client.prototype, "verifyIdToken")
        .mockResolvedValue({ getPayload: () => payload } as never);
}


beforeEach(() => {
    vi.resetAllMocks();
});




// Hint: findOne is called first by googleId, then by email
describe("findOrCreateGoogleUser", () => {
    it("returns the existing user when the googleId is known", async () => {
        // Prepare fake databse for the user
        const existing = fakeUser({ googleId: "gl", email: "a@x.com" });
        vi.mocked(User.findOne).mockResolvedValueOnce(existing);

        // Call the function
        const result = await findOrCreateGoogleUser({ sub: "gl", email: "a@x.com"});

        // Check same user back
        expect(result).toBe(existing);
        expect(User.create).not.toHaveBeenCalled();
    });
    it("creates a verified user when nobody matches", async () => {
        // Prepare both searchs find nobody and create returns the new user
        const created = fakeUser({ googleId: "g1", email: "a@x.com"});

        vi.mocked(User.findOne)
            .mockResolvedValueOnce(null) // by googleId
            .mockResolvedValueOnce(null) // by email
        vi.mocked(User.create).mockResolvedValueOnce(created as never);

        // Call function
        const result = await findOrCreateGoogleUser({sub: "g1", email: "a@x.com"});

        // Check
        expect(result).toBe(created);
        expect(User.create).toHaveBeenCalledWith(
            expect.objectContaining({ googleId: "g1", email: "a@x.com", emailVerified: true})
        );
    });
    it("links Google to a verified account and keeps its password", async () => {
        // Prepare: not found by googleId, found by email
        const user = fakeUser({
            email: "a@x.com",
            emailVerified: true,
            passwordHash: "hash",
            sessionVersion: 0,
            set: vi.fn(),
            save: vi.fn(),
        });
        vi.mocked(User.findOne)
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(user);

        const result = await findOrCreateGoogleUser({ sub: "g1", email: "a@x.com" });

        // Check: searched by googleId first, then by email
        expect(User.findOne).toHaveBeenNthCalledWith(1, { googleId: "g1" });
        expect(User.findOne).toHaveBeenNthCalledWith(2, { email: "a@x.com" });

        // Check: linked and saved, nothing removed
        expect(result).toBe(user);
        expect(user.googleId).toBe("g1");
        expect(user.save).toHaveBeenCalledOnce();
        expect(user.passwordHash).toBe("hash");
        expect(user.set).not.toHaveBeenCalled();
        expect(user.sessionVersion).toBe(0);
        expect(User.create).not.toHaveBeenCalled();
    });
    it("removes the password and tokens of an unverified account", async () => {
        const user = fakeUser({
            email: "a@x.com",
            emailVerified: false,
            sessionVersion: 0,
            set: vi.fn(),
            save: vi.fn(),
        });
        vi.mocked(User.findOne)
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(user);

        await findOrCreateGoogleUser({ sub: "g1", email: "a@x.com" });

        // Check: every way the old owner could sign in is removed
        expect(user.set).toHaveBeenCalledWith("passwordHash", undefined);
        expect(user.set).toHaveBeenCalledWith("verificationTokenHash", undefined);
        expect(user.set).toHaveBeenCalledWith("resetTokenHash", undefined);
        expect(user.sessionVersion).toBe(1);
        expect(user.emailVerified).toBe(true);
        expect(user.googleId).toBe("g1");
        expect(user.save).toHaveBeenCalledOnce();
    });
    it("throws when the email is linked to another Google account", async () => {
        const user = fakeUser({ googleId: "other", emailVerified: true, save: vi.fn() });
        vi.mocked(User.findOne)
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(user);

        await expect(findOrCreateGoogleUser({ sub: "g1", email: "a@x.com" }))
            .rejects.toThrow("already linked");
        expect(user.save).not.toHaveBeenCalled();
    });
    it("returns the existing user when a parallel login created it first", async () => {
        // Prepare: nobody at first, create hits the unique index, then the user is there
        const existing = fakeUser({ googleId: "g1", email: "a@x.com" });
        vi.mocked(User.findOne)
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(existing);
        vi.mocked(User.create).mockRejectedValueOnce(
            Object.assign(new Error("duplicate key"), { code: 11000 })
        );

        const result = await findOrCreateGoogleUser({ sub: "g1", email: "a@x.com" });

        expect(result).toBe(existing);
    });
});

describe("verifyGoogleIdToken", () => {
    it("returns sub, email and name for a valid token", async () => {
        const verify = mockGooglePayload({ sub: "g1", email: "a@x.com", email_verified: true, name: "Ana" });

        const claims = await verifyGoogleIdToken("token");

        expect(claims).toEqual({ sub: "g1", email: "a@x.com", name: "Ana" });
        // The token must be meant for our app ("x" is GOOGLE_CLIENT_ID in vitest.config.ts)
        expect(verify).toHaveBeenCalledWith({ idToken: "token", audience: "x" });
    });
    it("throws when email_verified is false", async () => {
        mockGooglePayload({ sub: "g1", email: "a@x.com", email_verified: false });
        await expect(verifyGoogleIdToken("token")).rejects.toThrow("No verified email");
    });
    it("throws when the email is missing", async () => {
        mockGooglePayload({ sub: "g1", email_verified: true });
        await expect(verifyGoogleIdToken("token")).rejects.toThrow("Missing credentials");
    });
    it("throws when the token has no payload", async () => {
        mockGooglePayload(undefined);
        await expect(verifyGoogleIdToken("token")).rejects.toThrow("no payload");
    });
});
