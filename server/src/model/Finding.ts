import mongoose from "mongoose";
import { findingStatusSchema } from "../schemas/scan.js";
import { FINDING_CATEGORIES } from "../scanner/findingCategory.js";

const findingSchema = new mongoose.Schema(
  {
    // Relations
    scanId: { type: mongoose.Schema.Types.ObjectId, ref: "Scan", required: true },

    // Source: which tool and which check found it
    scanner: { type: String, enum: ["nuclei", "zap"], required: true },
    ruleId: { type: String, required: true },

    // What it is
    title: { type: String, required: true },
    severity: { type: String, enum: ["critical", "high", "medium", "low"], required: true },
    cweId: { type: String },
    description: { type: String, required: true },
    recommendation: { type: String },
    // Picks the client's explanation + fix text (sqli, xss, ...). Optional: older findings have none.
    category: { type: String, enum: FINDING_CATEGORIES },

    // Where it is
    url: { type: String, required: true },
    filePath: { type: String },     // from GitHub linking, later
    lineNumber: { type: Number },   // from GitHub linking, later

    // Your app's state
    status: { type: String, enum: findingStatusSchema.options, default: "open", required: true },
  },
  { timestamps: true }
);

findingSchema.index({ scanId: 1, severity: 1 });

export const Finding = mongoose.model("Finding", findingSchema);