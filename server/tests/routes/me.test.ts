import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

// Test: GET /me (src/routes/auth/session.ts), with a faked database

const findUser = vi.hoisted(() => vi.fn());
vi.mock("../../src/model/User.js", () => ({ User: { findById: findUser } }));

const { default: sessionRouter } = await import("../../src/routes/auth/session.js");
let server: Server;

beforeAll(async () => {
    const app = express();
    app.use((req, _res, next) => {
        Object.assign(req, { session: { userId: "u", sessionVersion: 0 } });
        next();
    });
    app.use(sessionRouter);
    await new Promise<void>((resolve) => {
        server = app.listen(0, "127.0.0.1", () => resolve());
    });
});
afterAll(() => {
    server.close();
});

it.each(["user", "admin"])("GET /me returns the role (%s) and no secrets", async (role) => {
    const visible = { id: "u", name: "A", email: "a@example.com", emailVerified: true, role };
    findUser.mockResolvedValue({ ...visible, sessionVersion: 0, passwordHash: "secret" });

    const { port } = server.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}/me`);
    expect(await res.json()).toEqual({ user: visible });
});
