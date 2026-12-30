import mongoose from "mongoose";
import { findingStatusSchema } from "../schemas/scan.js";
import { SCANNERS } from "../types/findings.js";

const findingSchema = new mongoose.Schema(
  {
    // Relations
    scanId: { type: mongoose.Schema.Types.ObjectId, ref: "Scan", required: true },

    // Source: which tool and which check found it
    scanner: { type: String, enum: SCANNERS, required: true },
    ruleId: { type: String, required: true },

    // What it is
    title: { type: String, required: true },
    severity: { type: String, enum: ["critical", "high", "medium", "low"], required: true },
    cweId: { type: String },
    description: { type: String, required: true },
    recommendation: { type: String },

    // Where it is
    url: { type: String, required: true },
    // Code scans: where in the repo. `url` is then the GitHub permalink (pinned to a commit SHA).
    filePath: { type: String },
    lineNumber: { type: Number },
    endLineNumber: { type: Number },

    // Your app's state
    status: { type: String, enum: findingStatusSchema.options, default: "open", required: true },
  },
  { timestamps: true }
);

findingSchema.index({ scanId: 1, severity: 1 });

export const Finding = mongoose.model("Finding", findingSchema);