import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        include: ["tests/**/*.test.ts"],
        // Route tests hash real bcrypt passwords (cost 12) and start an in-memory MongoDB
        testTimeout: 20_000,
        hookTimeout: 60_000,
        // Fake values: env.ts throws on import if any is missing
        env: {
            NODE_ENV: "development",
            SERVER_PORT: "4999",
            CLIENT_URL: "http://localhost:3000",
            SERVER_URL: "http://localhost:4999",
            MONGODB_URI: "mongodb://127.0.0.1:27017/test",
            SESSION_SECRET: "test-secret-that-is-at-least-32-chars",
            COOKIE_NAME: "test.sid",
            GITHUB_CLIENT_ID: "x",
            GITHUB_CLIENT_SECRET: "x",
            GOOGLE_CLIENT_ID: "x",
            GOOGLE_CLIENT_SECRET: "x",
            RESEND_API_KEY: "re_x",
            MAIL_FROM: "test@example.com",
            NUCLEI_PATH: "/bin/true",
            KATANA_PATH: "/bin/true",
            SCAN_ALLOWLIST: "example.com",
        },
    },
});
