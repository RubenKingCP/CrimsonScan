import type { NextFunction, Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireAdmin } from "../../src/middleware/requireAdmin.js";
import { User } from "../../src/model/User.js";

// Test: src/middleware/requireAdmin.ts (the database is faked)

const exists = vi.spyOn(User, "exists");

/** Runs the middleware for a session and reports what it did. */
async function run(userId: string | undefined): Promise<{ status: number | null; passed: boolean }> {
    let status: number | null = null;
    const res = {
        status(code: number) { status = code; return this; },
        json() { return this; },
    } as unknown as Response;
    const next = vi.fn<NextFunction>();

    await requireAdmin({ session: { userId } } as unknown as Request, res, next);
    return { status, passed: next.mock.calls.length === 1 };
}

beforeEach(() => {
    exists.mockReset();
});

describe("requireAdmin", () => {
    it("lets an admin through", async () => {
        exists.mockResolvedValueOnce({ _id: "1" } as never);
        expect(await run("1")).toEqual({ status: null, passed: true });
        expect(exists).toHaveBeenCalledWith({ _id: "1", role: "admin" });
    });

    it("answers 403 for a normal user", async () => {
        exists.mockResolvedValueOnce(null as never);
        expect(await run("1")).toEqual({ status: 403, passed: false });
    });

    it("answers 403 without a session, without asking the database", async () => {
        expect(await run(undefined)).toEqual({ status: 403, passed: false });
        expect(exists).not.toHaveBeenCalled();
    });
});
