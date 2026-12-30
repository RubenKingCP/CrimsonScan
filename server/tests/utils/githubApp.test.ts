import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createPublicKey, createVerify, generateKeyPairSync, type KeyObject } from "node:crypto";
import { privateRepoSchema } from "../../src/schemas/githubApp.js";

// Test: src/utils/githubApp.ts and src/config/env.ts (GITHUB_APP_*)

// A throwaway RSA key, like the one GitHub generates for the App
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

// env.ts reads process.env once on import, so set the App vars first, then import
type GithubAppModule = typeof import("../../src/utils/githubApp.js");
let app: GithubAppModule;

beforeAll(async () => {
    vi.stubEnv("GITHUB_APP_SLUG", "crimsonscan-test");
    vi.stubEnv("GITHUB_APP_CLIENT_ID", "Iv23test");
    vi.stubEnv("GITHUB_APP_CLIENT_SECRET", "secret");
    vi.stubEnv("GITHUB_APP_PRIVATE_KEY_BASE64", Buffer.from(pem).toString("base64"));
    vi.resetModules();
    app = await import("../../src/utils/githubApp.js");
});

afterEach(() => {
    vi.unstubAllGlobals();
});

/** Splits a JWT and decodes its JSON parts. */
function decodeJwt(jwt: string): { header: unknown; payload: unknown; signed: string; signature: Buffer } {
    const [h = "", p = "", s = ""] = jwt.split(".");
    return {
        header: JSON.parse(Buffer.from(h, "base64url").toString()),
        payload: JSON.parse(Buffer.from(p, "base64url").toString()),
        signed: `${h}.${p}`,
        signature: Buffer.from(s, "base64url"),
    };
}

describe("createAppJwt", () => {
    it("has the claims GitHub asks for and a valid RS256 signature", () => {
        const jwt = app.createAppJwt("Iv23test", privateKey, 1_000_000);
        const { header, payload, signed, signature } = decodeJwt(jwt);

        expect(header).toEqual({ alg: "RS256", typ: "JWT" });
        expect(payload).toEqual({ iat: 1_000_000 - 60, exp: 1_000_000 + 540, iss: "Iv23test" });

        const publicKey: KeyObject = createPublicKey(privateKey);
        expect(createVerify("RSA-SHA256").update(signed).verify(publicKey, signature)).toBe(true);
    });

    it("expires in under 10 minutes", () => {
        const { payload } = decodeJwt(app.createAppJwt("x", privateKey, 0));
        const { iat, exp } = payload as { iat: number; exp: number };
        expect(exp - 0).toBeLessThanOrEqual(600);
        expect(exp - iat).toBeLessThanOrEqual(600);
    });
});

describe("toInstallations", () => {
    it("keeps our App's installations and drops other apps and unknown accounts", () => {
        const result = app.toInstallations([
            { id: 1, app_slug: "crimsonscan-test", account: { login: "Me", type: "User" } },
            { id: 2, app_slug: "other-app", account: { login: "Me", type: "User" } },
            { id: 3, app_slug: "crimsonscan-test", account: null },
            { id: 4, app_slug: "crimsonscan-test", account: { login: "ent", type: "Enterprise" } },
            { id: 5, app_slug: "crimsonscan-test", account: { login: "Org", type: "Organization" } },
        ], "crimsonscan-test");
        expect(result).toEqual([
            { installationId: 1, accountLogin: "Me", accountType: "User" },
            { installationId: 5, accountLogin: "Org", accountType: "Organization" },
        ]);
    });
});

describe("findInstallationForOwner", () => {
    const installations = [{ installationId: 7, accountLogin: "RubenKingCP", accountType: "User" }] as const;

    it("matches the owner without caring about case", () => {
        expect(app.findInstallationForOwner(installations, "rubenkingcp")?.installationId).toBe(7);
    });
    it("returns undefined for an account the user never connected", () => {
        expect(app.findInstallationForOwner(installations, "someone-else")).toBeUndefined();
    });
});

describe("getRepoToken", () => {
    const installations = [{ installationId: 7, accountLogin: "me", accountType: "User" }] as const;

    it("asks for a read-only token limited to the one repo", async () => {
        const fetchMock = vi.fn(async (): Promise<Response> =>
            new Response(JSON.stringify({ token: "ghs_x", expires_at: "2030-01-01T00:00:00Z" }), { status: 201 }));
        vi.stubGlobal("fetch", fetchMock);

        expect(await app.getRepoToken(installations, "me", "secret-repo")).toEqual({ ok: true, token: "ghs_x" });

        const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
        expect(url).toBe("https://api.github.com/app/installations/7/access_tokens");
        expect(JSON.parse(String(init.body))).toEqual({
            permissions: { contents: "read", metadata: "read" },
            repositories: ["secret-repo"],
        });
    });

    it("refuses an owner the user never connected, without calling GitHub", async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);
        expect(await app.getRepoToken(installations, "victim", "repo")).toEqual({ ok: false, error: "not_connected" });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("maps 422 to a repo that was not shared and 404 to an uninstalled App", async () => {
        vi.stubGlobal("fetch", vi.fn(async (): Promise<Response> => new Response("{}", { status: 422 })));
        expect(await app.getRepoToken(installations, "me", "other")).toEqual({ ok: false, error: "not_shared" });

        vi.stubGlobal("fetch", vi.fn(async (): Promise<Response> => new Response("{}", { status: 404 })));
        expect(await app.getRepoToken(installations, "me", "repo")).toEqual({ ok: false, error: "uninstalled" });
    });
});

describe("buildAppAuthorizeUrl", () => {
    it("sends state and an S256 PKCE challenge to our callback", () => {
        const url = new URL(app.buildAppAuthorizeUrl("st", "ch"));
        expect(url.origin + url.pathname).toBe("https://github.com/login/oauth/authorize");
        expect(url.searchParams.get("client_id")).toBe("Iv23test");
        expect(url.searchParams.get("state")).toBe("st");
        expect(url.searchParams.get("code_challenge")).toBe("ch");
        expect(url.searchParams.get("code_challenge_method")).toBe("S256");
        expect(url.searchParams.get("redirect_uri")).toBe("http://localhost:4999/github-app/callback");
    });
});

describe("privateRepoSchema", () => {
    it("accepts normal GitHub names", () => {
        expect(privateRepoSchema.safeParse({ owner: "RubenKingCP", repo: "my.app_v2-test" }).success).toBe(true);
    });
    it.each(["..", "a/b", "x?y", "a#b", "", "a b"])("rejects %j, which could change the API path", (bad: string) => {
        expect(privateRepoSchema.safeParse({ owner: "me", repo: bad }).success).toBe(false);
    });
});

describe("env GITHUB_APP_*", () => {
    it("fails at boot when only some of the four are set", async () => {
        vi.stubEnv("GITHUB_APP_PRIVATE_KEY_BASE64", "");
        vi.resetModules();
        await expect(import("../../src/config/env.js")).rejects.toThrow(/Set all of GITHUB_APP_SLUG/);
        vi.stubEnv("GITHUB_APP_PRIVATE_KEY_BASE64", Buffer.from(pem).toString("base64"));
    });
    it("fails at boot when the key is not a PEM", async () => {
        vi.stubEnv("GITHUB_APP_PRIVATE_KEY_BASE64", Buffer.from("not a key").toString("base64"));
        vi.resetModules();
        await expect(import("../../src/config/env.js")).rejects.toThrow(/not a base64-encoded PEM/);
        vi.stubEnv("GITHUB_APP_PRIVATE_KEY_BASE64", Buffer.from(pem).toString("base64"));
    });
});
