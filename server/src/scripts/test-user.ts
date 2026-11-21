import { User } from "../model/User.js"
import mongoose from "mongoose";
import { connectToDatabase } from "../db/connect.js";

await connectToDatabase();

try {
    const user = await User.create({
        name: "User1",
        email: "  uSer1@gmail.com   ",
        passwordHash: "hashedpass"
    });
    console.log("User Creation Test Status: Success");
} catch (error) {
    console.error(`User Creation Test Status: ${error}`);
} finally {
    await mongoose.disconnect();
} 


