// Imports
// Express
import express, { json } from "express";

// .env
import { env } from "./config/env.js";

// cors, helmet
import cors from "cors";
import helmet from "helmet";

// Routers
import healthRouter from "./routes/health.js";
import authRouter from "./routes/auth.js";
import { errorHandler } from "./middleware/errorHandler.js";


// Express definition
const app = express();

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

// Error handler
app.use(errorHandler);

// Export app
export default app;