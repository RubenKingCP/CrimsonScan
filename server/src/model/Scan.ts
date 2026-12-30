import mongoose, { type HydratedDocument, type InferSchemaType, type Types } from "mongoose";
import { SCAN_STATUSES, SCAN_TYPES } from "../types/scan.js";
import { ROUTE_METHODS } from "../types/codeMap.js";

/** One route of a scanned repo (see CodeRoute). Paths and lines only, never code. */
const codeRouteSchema = new mongoose.Schema(
  {
    method: { type: String, enum: ROUTE_METHODS, required: true },
    pattern: { type: String, required: true },
    file: { type: String, required: true },
    line: { type: Number, required: true },
    handlerFile: { type: String, required: true },
    handlerLine: { type: Number, required: true },
    files: { type: [String], default: undefined },
  },
  { _id: false },
);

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
        },
        { _id: false },
      ),
      required: false,
    },

    // Code scans only: the repo's route map, for linking website findings to code.
    // Large, so GET /scans/:id leaves it out (.select("-codeRoutes")).
    codeRoutes: { type: [codeRouteSchema], default: undefined },

    // Website scans only: the code scan its findings were last linked to (POST /scans/:id/code-link).
    linkedCodeScanId: { type: mongoose.Schema.Types.ObjectId, ref: "Scan" },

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