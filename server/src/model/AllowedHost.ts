import mongoose from "mongoose";

const allowedHostSchema = new mongoose.Schema(
  {
    // Bare hostname, lowercase, no trailing dot (checked by hostnameSchema before it gets here)
    hostname: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Why it was added, e.g. "demo site for the course"
    note: { type: String, trim: true, maxlength: 200 },
    // The admin who added it
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

/** A hostname that may be scanned, managed by admins (collection "allowedhosts"). */
export const AllowedHost = mongoose.model("AllowedHost", allowedHostSchema);
