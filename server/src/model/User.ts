import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    // Profile
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    avatarURL: { type: String },

    // Login methods
    passwordHash: { type: String, select: false },          // absent for GitHub/Google-only users
    githubId: { type: String, unique: true, sparse: true },
    googleId: { type: String, unique: true, sparse: true },

    // Email verification
    emailVerified: { type: Boolean, default: false },
    verificationTokenHash: { type: String, select: false },
    verificationTokenExpiryDate: { type: Date },

    // Password reset
    resetTokenHash: { type: String, select: false },
    resetTokenExpiryDate: { type: Date, select: false },

    // Sessions
    sessionVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);

export const User = mongoose.model("User", userSchema);

/** A user document as returned by the User model. */
export type UserDoc = InstanceType<typeof User>;
