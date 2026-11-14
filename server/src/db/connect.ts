import mongoose from "mongoose";
import { env } from "../config/env.js";

export async function connectToDatabase() {
    try {
        await mongoose.connect(env.MONGODB_URI);
        console.log("Database Connection Status: Connected to MongoDB database!")
    } catch (error) {
        console.error(`Database Connection Status: ${error}`);
        process.exit(1);
    }
    
}