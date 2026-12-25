import dns from "node:dns/promises";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { isSafeUrl } from "../../src/utils/ssrf.js";

// Test: src/utils/ssrf.ts

// Replaces DNS, so no network is needed
vi.mock("node:dns/promises", () => ({
    default: { lookup: vi.fn() },
}));

// Sets which addresses the hostname resolves to
function resolvesTo(...addresses: string[]) {
    const answer = addresses.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
    vi.mocked(dns.lookup).mockResolvedValueOnce(answer as never);
}

beforeEach(() => {
    vi.resetAllMocks();
});

describe("isSafeUrl", () => {
    it("allows a public IPv4 address", async () => {
        resolvesTo("93.184.216.34");
        expect(await isSafeUrl("https://example.com")).toBe(true);
    });
    it("allows a public IPv6 address", async () => {
        resolvesTo("2606:4700:4700::1111");
        expect(await isSafeUrl("https://example.com")).toBe(true);
    });

    // it.each runs the same test once per value
    it.each(["127.0.0.1", "::1"])("blocks loopback (%s)", async (address) => {
        resolvesTo(address);
        expect(await isSafeUrl("http://localhost")).toBe(false);
    });
    it.each(["10.0.0.5", "172.16.0.1", "172.31.255.255", "192.168.1.1"])("blocks private range (%s)", async (address) => {
        resolvesTo(address);
        expect(await isSafeUrl(`http://${address}`)).toBe(false);
    });
    it("blocks the cloud metadata address (169.254.169.254)", async () => {
        resolvesTo("169.254.169.254");
        expect(await isSafeUrl("http://169.254.169.254/latest/meta-data")).toBe(false);
    });
    it("blocks the Tailscale range (100.64.x)", async () => {
        resolvesTo("100.64.0.1");
        expect(await isSafeUrl("http://100.64.0.1")).toBe(false);
    });
    // First and last address of each range
    it.each([
        "198.18.0.0", "198.19.255.255",
        "224.0.0.0", "239.255.255.255",
        "240.0.0.0", "255.255.255.255",
        "64:ff9b::", "64:ff9b::c0a8:101", "64:ff9b::ffff:ffff",
    ])("blocks reserved range (%s)", async (address) => {
        resolvesTo(address);
        expect(await isSafeUrl("https://evil.example.com")).toBe(false);
    });
    // Fails if a range is made too wide by mistake
    it.each([
        "198.17.255.255", "198.20.0.0", "223.255.255.255", "64:ff9b::1:0:0",
    ])("allows the address next to a reserved range (%s)", async (address) => {
        resolvesTo(address);
        expect(await isSafeUrl("https://example.com")).toBe(true);
    });
    it("blocks a public hostname that resolves to a private address", async () => {
        resolvesTo("10.0.0.5");
        expect(await isSafeUrl("https://evil.example.com")).toBe(false);
    });
    it("blocks when only one of several addresses is private", async () => {
        resolvesTo("93.184.216.34", "10.0.0.5");
        expect(await isSafeUrl("https://evil.example.com")).toBe(false);
    });
    it("blocks an IPv4 address written as IPv6 (::ffff:127.0.0.1)", async () => {
        resolvesTo("::ffff:127.0.0.1");
        expect(await isSafeUrl("http://[::ffff:127.0.0.1]")).toBe(false);
    });
    it("blocks a hostname that does not resolve", async () => {
        vi.mocked(dns.lookup).mockRejectedValueOnce(new Error("ENOTFOUND"));
        expect(await isSafeUrl("https://nope.example.com")).toBe(false);
    });
    it("removes the brackets from an IPv6 URL before the lookup", async () => {
        resolvesTo("::1");
        await isSafeUrl("http://[::1]:3000");
        expect(dns.lookup).toHaveBeenCalledWith("::1", { all: true });
    });
});
