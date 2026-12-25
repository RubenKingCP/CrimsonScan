import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import mongoose from "mongoose";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Test: src/routes/admin.ts + requireAdmin, with a faked database, DNS and site check

const mocks = vi.hoisted(() => ({
    findUser: vi.fn(),
    create: vi.fn(),
    remove: vi.fn(),
    isSafeUrl: vi.fn(),
    isReachable: vi.fn(),
}));

const HOSTS = [{ _id: "h1", hostName: "shop.com" }];

vi.mock("../../src/model/User.js", () => ({ User: { findById: () => ({ exec: mocks.findUser }) } }));
vi.mock("../../src/model/AllowedHost.js", () => ({
    AllowedHost: {
        find: () => ({ sort: () => ({ select: () => ({ lean: async () => HOSTS }) }) }),
        create: mocks.create,
        findByIdAndDelete: mocks.remove,
    },
}));
vi.mock("../../src/utils/ssrf.js", () => ({ isSafeUrl: mocks.isSafeUrl }));
vi.mock("../../src/utils/reachable.js", () => ({ isReachable: mocks.isReachable }));

const { default: adminRouter } = await import("../../src/routes/admin.js");
const { requireVerified } = await import("../../src/middleware/requireVerified.js");
const { requireAdmin } = await import("../../src/middleware/requireAdmin.js");
const { errorHandler } = await import("../../src/middleware/errorHandler.js");

const ID = "64b000000000000000000001";
let server: Server;
let loggedIn: boolean;

async function call(method: string, path: string, body?: unknown): Promise<{ status: number; data: unknown }> {
    const { port } = server.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
        method,
        ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    const text = await res.text();
    return { status: res.status, data: text === "" ? null : JSON.parse(text) };
}

const add = (host: unknown) => call("POST", "/admin/hosts", { host });

beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
        Object.assign(req, { session: loggedIn ? { userId: "u", sessionVersion: 0 } : {} });
        next();
    });
    app.use("/admin", requireVerified, requireAdmin, adminRouter);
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
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    loggedIn = true;
    mocks.findUser.mockResolvedValue({ role: "admin", sessionVersion: 0, emailVerified: true });
    mocks.create.mockImplementation(async (doc: { hostName: string }) => ({ _id: "h1", ...doc }));
    mocks.remove.mockResolvedValue({ _id: ID });
    mocks.isSafeUrl.mockResolvedValue(true);
    mocks.isReachable.mockResolvedValue(true);
});

describe("who gets in", () => {
    const routes = [["GET", "/admin/hosts"], ["POST", "/admin/hosts"], ["DELETE", `/admin/hosts/${ID}`]] as const;

    it.each(routes)("answers 404 to a normal user (%s %s)", async (method, path) => {
        mocks.findUser.mockResolvedValue({ role: "user", sessionVersion: 0, emailVerified: true });
        const res = await call(method, path, method === "POST" ? { host: "shop.com" } : undefined);
        expect(res).toEqual({ status: 404, data: { error: "Not found." } });
        expect(mocks.create).not.toHaveBeenCalled();
        expect(mocks.remove).not.toHaveBeenCalled();
    });
    it("answers 401 without a login", async () => {
        loggedIn = false;
        expect((await call("GET", "/admin/hosts")).status).toBe(401);
    });
    it("lists the hosts for an admin", async () => {
        expect(await call("GET", "/admin/hosts")).toEqual({ status: 200, data: { hosts: HOSTS, fixedHosts: ["example.com"] } });
    });
});

describe("POST /admin/hosts", () => {
    it.each(["shop.com", "  Shop.com ", "https://Shop.com/cart?id=5", "http://shop.com:8080"])(
        "saves %s as shop.com", async (host) => {
            expect((await add(host)).status).toBe(201);
            expect(mocks.create).toHaveBeenCalledWith({ hostName: "shop.com" });
        });
    it.each(["not a site", "", "localhost", "192.168.1.1", "http://[::1]", "ftp://shop.com", "javascript:alert(1)", 5, undefined])(
        "says that %s is not a URL", async (host) => {
            expect(await add(host)).toEqual({ status: 400, data: { error: "This is not a valid site URL." } });
            expect(mocks.isReachable).not.toHaveBeenCalled();
            expect(mocks.create).not.toHaveBeenCalled();
        });
    it("never contacts a host that fails the SSRF check", async () => {
        mocks.isSafeUrl.mockResolvedValue(false);
        expect((await add("shop.com")).status).toBe(400);
        expect(mocks.isReachable).not.toHaveBeenCalled();
        expect(mocks.create).not.toHaveBeenCalled();
    });
    it("does not save a site that does not respond", async () => {
        mocks.isReachable.mockResolvedValue(false);
        expect(await add("shop.com")).toEqual({ status: 400, data: { error: "This site did not respond." } });
        expect(mocks.create).not.toHaveBeenCalled();
    });
    it("answers 409 for a host that is already stored", async () => {
        mocks.create.mockRejectedValue(new mongoose.mongo.MongoServerError({ message: "E11000", code: 11000 }));
        expect((await add("shop.com")).status).toBe(409);
    });
});

describe("DELETE /admin/hosts/:hostId", () => {
    it("removes a host", async () => {
        expect((await call("DELETE", `/admin/hosts/${ID}`)).status).toBe(204);
    });
    it("answers 404 for an unknown or malformed id", async () => {
        mocks.remove.mockResolvedValue(null);
        expect((await call("DELETE", `/admin/hosts/${ID}`)).status).toBe(404);
        expect((await call("DELETE", "/admin/hosts/abc")).status).toBe(404);
        expect(mocks.remove).toHaveBeenCalledOnce();
    });
});
