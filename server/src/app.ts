// Imports
// Express
import express, { json } from "express";

// .env
import { env } from "./config/env.js";

// Session, store and middleware
import { errorHandler } from "./middleware/errorHandler.js";
import { requireAdmin } from "./middleware/requireAdmin.js";
import { requireVerified } from "./middleware/requireVerified.js";
import session from "express-session";
import MongoStore from "connect-mongo";

// cors, helmet
import cors from "cors";
import helmet from "helmet";

// Routers
import healthRouter from "./routes/health.js";
import authRouter from "./routes/auth/index.js";
import scansRouter from "./routes/scans.js";
import findingsRouter from "./routes/findings.js";
import statsRouter from "./routes/stats.js";
import adminRouter from "./routes/admin.js";
import passwordRouter from "./routes/auth/password.js";

// Express definition
const app = express();

// trust 1 hop (cloudflared): real https + client IP for secure cookies and rate limit
app.set("trust proxy", 1); 

// Enable helmet secure headers (also removes x-powered-by)
app.use(helmet());

// CORS: only our client may read responses, cookies allowed
app.use(cors({ origin: env.CLIENT_URL, credentials: true }));

// Parse JSON bodies, max 10kb
app.use(json({ limit: "10kb" }));

// Session initialize
app.use(
    session({
        secret: env.SESSION_SECRET, // Secret from env
        name: env.COOKIE_NAME, // Cookie name
        resave: false, // Write to Mongo only when something changed
        saveUninitialized: false, // Don't save empty sessions (no login = no session)
        store: MongoStore.create({ mongoUrl: env.MONGODB_URI }), // Where the sessions live
        cookie: {
            httpOnly: true, // JS can't read the cookie
            sameSite: "lax", // Sent on same-site requests + top-level GET links, blocked on cross-site POST/fetch (CSRF)
            secure: env.NODE_ENV === "production", // HTTPS only in production, plain http in dev
            maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
            ...(env.COOKIE_DOMAIN ? {
                domain: env.COOKIE_DOMAIN } : {}),
        },
    })
);


// Health check route
app.use("/health", healthRouter);

// Auth router
app.use("/auth", authRouter);

// Scans router
app.use("/scans", scansRouter);

// Findings router
app.use("/findings", findingsRouter);

// Stast router
app.use("/stats", statsRouter);

// Admin router (admins only)
app.use("/admin", requireVerified, requireAdmin, adminRouter);

// Password router
app.use("/auth", passwordRouter);

// Error handler
app.use(errorHandler);

// Export app
export default app;