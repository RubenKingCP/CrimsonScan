import { afterEach, describe, expect, it, vi } from "vitest";
import { tarballUrl } from "../../src/scanner/github/repoDownload.js";

// Test: tarballUrl in src/scanner/github/repoDownload.ts (private repo downloads)

const sha = "a".repeat(40);

/** A fetch that answers one redirect. */
function redirectTo(location: string, status: number = 302): ReturnType<typeof vi.fn> {
    return vi.fn(async (): Promise<Response> => new Response(null, { status, headers: { location } }));
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("tarballUrl", () => {
    it("goes straight to codeload for a public repo, with no API call", async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);
        expect(await tarballUrl({ owner: "OWASP", repo: "NodeGoat", sha }))
            .toBe(`https://codeload.github.com/OWASP/NodeGoat/tar.gz/${sha}`);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("asks the API with the token and returns the signed codeload URL, without following it", async () => {
        const signed = `https://codeload.github.com/me/app/legacy.tar.gz/${sha}?token=short-lived`;
        const fetchMock = redirectTo(signed);
        vi.stubGlobal("fetch", fetchMock);

        expect(await tarballUrl({ owner: "me", repo: "app", sha, token: "ghs_x" })).toBe(signed);

        const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
        expect(url).toBe(`https://api.github.com/repos/me/app/tarball/${sha}`);
        expect(init.redirect).toBe("manual");
        expect((init.headers as Record<string, string>).Authorization).toBe("Bearer ghs_x");
    });

    it("refuses a redirect to any other host", async () => {
        vi.stubGlobal("fetch", redirectTo("https://evil.example/x.tar.gz"));
        await expect(tarballUrl({ owner: "me", repo: "app", sha, token: "ghs_x" })).rejects.toThrow(/unexpected host/);
    });

    it("refuses a plain http codeload URL", async () => {
        vi.stubGlobal("fetch", redirectTo(`http://codeload.github.com/me/app/tar.gz/${sha}`));
        await expect(tarballUrl({ owner: "me", repo: "app", sha, token: "ghs_x" })).rejects.toThrow(/unexpected host/);
    });

    it("fails when GitHub answers without a redirect (e.g. 404 for a repo the token can't see)", async () => {
        vi.stubGlobal("fetch", vi.fn(async (): Promise<Response> => new Response("{}", { status: 404 })));
        await expect(tarballUrl({ owner: "me", repo: "app", sha, token: "ghs_x" })).rejects.toThrow(/HTTP 404/);
    });
});
