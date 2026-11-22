import app from "./app.js"
import { env } from "./config/env.js";
import { connectToDatabase } from "./db/connect.js";
import { recoverStaleScans, startRunner } from "./scanner/runner.js";

console.log("Getting server ready to start...")
await connectToDatabase();
await recoverStaleScans();
startRunner();

app.listen(env.SERVER_PORT, () => {
    console.log(`Server started. Listening on port ${env.SERVER_PORT}`);
});