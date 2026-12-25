import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isReachable } from "../../src/utils/reachable.js";

// Test: src/utils/reachable.ts, with a faked fetch (no real site is contacted)

const fakeFetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
    fakeFetch.mockReset();
    vi.stubGlobal("fetch", fakeFetch);
});
afterEach(() => {
    vi.unstubAllGlobals();
});

describe("isReachable", () => {
    it.each([200, 301, 404, 500])("accepts any answer (%i)", async (status) => {
        fakeFetch.mockResolvedValue(new Response("page", { status }));
        expect(await isReachable("shop.com")).toBe(true);
        expect(fakeFetch).toHaveBeenCalledOnce();
    });
    it("tries http when https does not answer", async () => {
        fakeFetch.mockRejectedValueOnce(new Error("refused")).mockResolvedValueOnce(new Response("page"));
        expect(await isReachable("shop.com")).toBe(true);
        expect(fakeFetch.mock.calls.map(([url]) => url)).toEqual(["https://shop.com/", "http://shop.com/"]);
    });
    it("is false when nothing answers", async () => {
        fakeFetch.mockRejectedValue(new Error("refused"));
        expect(await isReachable("shop.com")).toBe(false);
    });
    it("does not follow redirects and has a time limit", async () => {
        fakeFetch.mockResolvedValue(new Response("page"));
        await isReachable("shop.com");
        expect(fakeFetch.mock.calls[0]?.[1]?.redirect).toBe("manual");
        expect(fakeFetch.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
    });
});
