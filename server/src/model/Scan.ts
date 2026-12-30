import mongoose, { type HydratedDocument, type InferSchemaType, type Types } from "mongoose";
import { REPO_SOURCES, SCAN_STATUSES, SCAN_TYPES } from "../types/scan.js";

const scanSchema = new mongoose.Schema(
  {
    // Relations
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    // What to scan
    target: { type: String, required: true },
    // Same readonly list as Zod + client. Passing the `as const` tuple directly
    // (not an inline array) lets InferSchemaType give "light" | "standard" instead of string.
    type: { type: String, enum: SCAN_TYPES, default: "light", required: true },
    // Code scans only: the repo as separate fields (set by POST /scans), and the
    // exact commit that was scanned (set by the runner once GitHub answers).
    // `_id: false`: a sub-object, not a sub-document with its own id.
    repo: {
      type: new mongoose.Schema(
        {
          owner: { type: String, required: true },
          name: { type: String, required: true },
          sha: { type: String },
          // "app" = private repo read through the user's GitHub App installation
          source: { type: String, enum: REPO_SOURCES, default: "public", required: true },
        },
        { _id: false },
      ),
      required: false,
    },

    // Job state
    status: {
      type: String,
      enum: SCAN_STATUSES, // "pending" | "in_progress" | "completed" | "failed"
      default: "pending",
      required: true,
    },
    startedAt: { type: Date },   // set by the runner when it starts
    finishedAt: { type: Date },  // set when completed or failed
    error: { type: String },     // only when failed

    // Results summary (the findings themselves live in Finding)
    counts: {
      critical: { type: Number, default: 0 },
      high: { type: Number, default: 0 },
      medium: { type: Number, default: 0 },
      low: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

scanSchema.index({ userId: 1, createdAt: -1 });  // dashboard: "my latest scans"
scanSchema.index({ status: 1, createdAt: 1 });   // runner: "oldest pending scan"

/** Plain scan data, as stored (what .lean() returns, minus _id). */
export type ScanData = InferSchemaType<typeof scanSchema>;

/** A full Mongoose document: has .save(), change tracking, etc. */
export type ScanDocument = HydratedDocument<ScanData>;

/** The Scan model (collection "scans"). */
export const Scan = mongoose.model("Scan", scanSchema);

/** One row of the scans list (dashboard + scans table). Matches the .select() in GET /scans. */
export type ScanListRow = Pick<ScanData, "target" | "type" | "status" | "createdAt" | "counts"> & {
  readonly _id: Types.ObjectId;
};