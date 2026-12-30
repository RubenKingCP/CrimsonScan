import mongoose from "mongoose";
import { findingStatusSchema } from "../schemas/scan.js";
import { SCANNERS } from "../types/findings.js";
import { CODE_LINK_KINDS, ROUTE_METHODS } from "../types/codeMap.js";

/** One "possible cause in code" (see CodeLink). Where it is, never the code itself. */
const codeLinkSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: CODE_LINK_KINDS, required: true },
    method: { type: String, enum: ROUTE_METHODS, required: true },
    routePattern: { type: String, required: true },
    filePath: { type: String, required: true },
    lineNumber: { type: Number, required: true },
    endLineNumber: { type: Number, required: true },
    url: { type: String, required: true },
    codeFindingId: { type: mongoose.Schema.Types.ObjectId, ref: "Finding" },
    ruleId: { type: String },
    title: { type: String },
  },
  { _id: false },
);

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
    // Website findings: possible causes in a linked code scan (empty until linked).
    codeLinks: { type: [codeLinkSchema], default: undefined },

    // Your app's state
    status: { type: String, enum: findingStatusSchema.options, default: "open", required: true },
  },
  { timestamps: true }
);

findingSchema.index({ scanId: 1, severity: 1 });

export const Finding = mongoose.model("Finding", findingSchema);