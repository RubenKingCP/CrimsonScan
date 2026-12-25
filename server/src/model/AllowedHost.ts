import mongoose, { type InferSchemaType } from "mongoose";

const allowedHostSchema = new mongoose.Schema(
  {
    // Bare hostname, e.g. "shop.com". Lowercase, so it matches what normalizeHost returns.
    hostName: { type: String, required: true, unique: true, trim: true, lowercase: true },
  },
  { timestamps: true }
);

/** Plain allowed host data, as stored. */
export type AllowedHostData = InferSchemaType<typeof allowedHostSchema>;

/** Hosts that may be scanned, on top of SCAN_ALLOWLIST (collection "allowedhosts"). */
export const AllowedHost = mongoose.model("AllowedHost", allowedHostSchema);
