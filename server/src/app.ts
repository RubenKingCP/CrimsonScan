// Imports
// Express
import express, { json } from "express";

// .env
import { env } from "./config/env.js";

// Session, store and middleware
import { errorHandler } from "./middleware/errorHandler.js";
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


// Express definition
const app = express();

// Session initalize
app.use(
    session({
        secret: env.SESSION_SECRET, // Secret from env
        name: env.COOKIE_NAME, // Cookies names
        resave: false, // Write to mongdv only when smt is changed
        saveUninitialized: false, // Dont save sessions wihtout login meaning mept yones
        store: MongoStore.create( { mongoUrl: env.MONGODB_URI}), // Where the essions lives
        cookie: {
            httpOnly: true, // Js cant read the cookie
            sameSite: "lax", // Only works for same site requests
            secure: false,  // Allowed over plain http for now TODO: CHANGE TO FLASE AND HTTPS
            maxAge: 1000 * 60 * 60 * 24 * 7, // ms * sec * min * hours * days
        }
    })
)

//CORS USE
app.use(cors({origin: env.CLIENT_URL, credentials: true}));

// Disable express header for info (Open source so kinda not needed but meh)
app.disable("x-powered-by");

// Enable helmet secure headers
app.use(helmet());

// Use json module
app.use(json({ limit: "10kb"}));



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

// Error handler
app.use(errorHandler);

// Export app
export default app;