import mongoose, { type HydratedDocument, type InferSchemaType, type Types} from "mongoose";

const scanSchema = new mongoose.Schema(
  {
    // Relations
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    // What to scan
    target: { type: String, required: true },
    type: { type: String, enum: ["light", "heavy"], required: true },

    // Job state
    status: {
      type: String,
      enum: ["pending", "in_progress", "completed", "failed"],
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

export const Scan = mongoose.model("Scan", scanSchema);

/** One row of the scans list (dashboard + scans table). Matches the .select() in GET /scans. */
export type ScanListRow = Pick<ScanData, "target" | "type" | "status" | "createdAt" | "counts"> & {
  _id: Types.ObjectId;
}; 