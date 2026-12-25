import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Test: POST /scans (src/routes/scans.ts) and POST /signup, with a faked database, DNS and email.
// SCAN_ALLOWLIST is "example.com" (vitest.config.ts)

const mocks = vi.hoisted(() => ({
    hostExists: vi.fn(),
    scanExists: vi.fn(),
    scanCreate: vi.fn(),
    userCreate: vi.fn(),
    isSafeUrl: vi.fn(),
}));

vi.mock("../../src/model/AllowedHost.js", () => ({ AllowedHost: { exists: mocks.hostExists } }));
vi.mock("../../src/model/Scan.js", () => ({ Scan: { exists: mocks.scanExists, create: mocks.scanCreate } }));
vi.mock("../../src/model/User.js", () => ({
    User: {
        findById: () => ({ exec: async () => ({ sessionVersion: 0, emailVerified: true }) }),
        create: mocks.userCreate,
    },
}));
vi.mock("../../src/utils/ssrf.js", () => ({ isSafeUrl: mocks.isSafeUrl }));
vi.mock("../../src/utils/email.js", () => ({ sendVerificationMail: vi.fn() }));
vi.mock("../../src/utils/password.js", () => ({ hashPassword: async () => "hash", verifyPassword: vi.fn() }));

const { default: scansRouter } = await import("../../src/routes/scans.js");
const { default: sessionRouter } = await import("../../src/routes/auth/session.js");
const { errorHandler } = await import("../../src/middleware/errorHandler.js");

let server: Server;
let userNumber = 0;

async function post(path: string, body: unknown): Promise<{ status: number; error: unknown }> {
    const { port } = server.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    const data = (await res.json()) as { error?: unknown };
    return { status: res.status, error: data.error };
}

beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
        Object.assign(req, { session: { userId: `user-${userNumber}`, sessionVersion: 0 } });
        next();
    });
    app.use("/scans", scansRouter);
    app.use(sessionRouter);
    app.use(errorHandler);
    await new Promise<void>((resolve) => {
        server = app.listen(0, "127.0.0.1", () => resolve());
    });
});

afterAll(() => {
    server.close();
    vi.restoreAllMocks();
});

beforeEach(() => {
    vi.clearAllMocks();
    userNumber += 1; // the rate limit counts per user
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.hostExists.mockResolvedValue(null);
    mocks.scanExists.mockResolvedValue(null);
    mocks.scanCreate.mockResolvedValue({ _id: "scan-1" });
    mocks.isSafeUrl.mockResolvedValue(true);
});

describe("POST /scans: allowlist", () => {
    it("allows a host from SCAN_ALLOWLIST", async () => {
        expect((await post("/scans", { target: "https://example.com" })).status).toBe(201);
    });
    it("allows a host stored in the database, whatever its spelling", async () => {
        mocks.hostExists.mockImplementation(async (filter: { hostName: string }) =>
            filter.hostName === "shop.com" ? { _id: "host-1" } : null);
        expect((await post("/scans", { target: "https://SHOP.com./cart?id=5" })).status).toBe(201);
    });
    it("refuses a host that is in neither", async () => {
        expect((await post("/scans", { target: "https://other.com" })).status).toBe(403);
        expect(mocks.scanCreate).not.toHaveBeenCalled();
    });
    it("creates no scan when the database lookup fails", async () => {
        mocks.hostExists.mockRejectedValue(new Error("database down"));
        expect((await post("/scans", { target: "https://other.com" })).status).toBe(500);
        expect(mocks.scanCreate).not.toHaveBeenCalled();
    });
    it("still applies the SSRF check to an allowed host", async () => {
        mocks.isSafeUrl.mockResolvedValue(false);
        expect((await post("/scans", { target: "https://example.com" })).status).toBe(400);
        expect(mocks.scanCreate).not.toHaveBeenCalled();
    });
});

describe("POST /scans: one active scan", () => {
    it("answers 409 when a scan is already running", async () => {
        mocks.scanExists.mockResolvedValue({ _id: "scan-0" });
        expect((await post("/scans", { target: "https://example.com" })).status).toBe(409);
    });
    it("answers 409 when another request created the scan first", async () => {
        mocks.scanCreate.mockRejectedValue(new mongoose.mongo.MongoServerError({ message: "E11000", code: 11000 }));
        const res = await post("/scans", { target: "https://example.com" });
        expect(res).toEqual({ status: 409, error: "You already have a scan running. Wait for it to finish." });
    });
    it("answers 500 on any other database error", async () => {
        mocks.scanCreate.mockRejectedValue(new Error("database down"));
        expect((await post("/scans", { target: "https://example.com" })).status).toBe(500);
    });
});

describe("POST /signup", () => {
    it("ignores a role sent by the user", async () => {
        mocks.userCreate.mockResolvedValue({ id: "u", name: "A", email: "a@example.com", emailVerified: false });
        const res = await post("/signup", {
            name: "A", email: "a@example.com", password: "long-password-1", role: "admin",
        });
        expect(res.status).toBe(201);
        expect(mocks.userCreate).toHaveBeenCalledOnce();
        expect(mocks.userCreate.mock.calls[0]?.[0]).not.toHaveProperty("role");
    });
});
