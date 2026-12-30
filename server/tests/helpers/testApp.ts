import type { Express } from "express";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { User } from "../../src/model/User.js";

// Helper for route tests: the real Express app on a throwaway in-memory MongoDB

/** The app under test and a way to shut its database down. */
export interface TestApp {
    readonly app: Express;
    readonly stop: () => Promise<void>;
}

/**
 * Starts an in-memory MongoDB, points the app at it and imports the app.
 *
 * The app must be imported only after `MONGODB_URI` is set, because `env.ts`
 * reads it and the session store connects to it when `app.ts` is first loaded.
 * Each test file runs in its own module graph, so each one gets its own app,
 * database and rate-limit counters.
 *
 * @returns The Express app and a `stop()` to call in `afterAll`.
 * @example
 * let t: TestApp;
 * beforeAll(async () => { t = await startTestApp(); });
 * afterAll(async () => { await t.stop(); });
 */
export async function startTestApp(): Promise<TestApp> {
    const mongo = await MongoMemoryServer.create();
    const uri = mongo.getUri("crimsonscan-test");
    process.env.MONGODB_URI = uri;

    await mongoose.connect(uri);
    // Wait for the unique indexes (email, githubId, googleId) so duplicate checks work
    await User.init();

    const { default: app } = await import("../../src/app.js");

    return {
        app,
        stop: async (): Promise<void> => {
            await mongoose.disconnect();
            await mongo.stop();
        },
    };
}

/**
 * Empties every Mongoose collection but keeps its indexes,
 * so one test never sees users left behind by another.
 *
 * @example
 * beforeEach(async () => { await clearDatabase(); });
 */
export async function clearDatabase(): Promise<void> {
    const collections = Object.values(mongoose.connection.collections);
    await Promise.all(collections.map((c) => c.deleteMany({})));
}
