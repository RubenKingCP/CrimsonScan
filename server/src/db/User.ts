import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
    name: {type: String, required: true, trim: true},
    email: {type: String, required: true, unique: true, trim: true, lowercase: true},
    passwordHash: {type: String, select: false, optional: true},
    emailVerified: {type: Boolean, default: false},
    verification_token_hash: {type: String, select: false},
    verification_token_expiry_date: {type: Date},
    reset_token_hash: {type: String, select: false},
    reset_token_expiry_date: {type: Date, select: false},
    sessionVersion: {type: Number, default: 0},
    githubId: {type: String, unique: true, sparse: true},
    avatarURL: String,
    lastLoginAt: Date
},
{ timestamps: true}
)

export const User = mongoose.model("User", userSchema);