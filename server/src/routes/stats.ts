import { Router } from "express";
import { requireVerified } from "../middleware/requireVerified.js";
import { Scan } from "../model/Scan.js";
import { Finding } from "../model/Finding.js";
import { toSeverityCounts, type SeverityRow } from "../utils/severity.js";

const statsRouter = Router();

/** Shape of the most frequent open issue, or null when there are none. */
interface TopIssueRow {
  _id: string;   // ruleId
  title: string; // a readable name for the dashboard card
  count: number;
}

/**
 * GET /stats
 * Dashboard numbers for the logged-in user: total scans, open and closed
 * findings per severity, and the most frequent open issue.
 * Findings have no userId, so ownership goes through the user's scan ids.
 */
statsRouter.get("/", requireVerified, async (req, res) => {
  const userId = req.session.userId;
  if (!userId) {
    return res.status(401).json({ error: "Login first!" });
  }

  // Bare ObjectIds (not { _id } objects): aggregate() does not cast, so $in needs real ids.
  // Empty array if the user has no scans, which makes every count 0.
  const scanIds = await Scan.find({ userId }).distinct("_id");

  // The three queries don't depend on each other, so run them in parallel
  // (one round trip of waiting instead of three).
  const [closedRows, openRows, topRows] = await Promise.all([
    Finding.aggregate<SeverityRow>([
      { $match: { scanId: { $in: scanIds }, status: "closed" } },
      { $group: { _id: "$severity", count: { $sum: 1 } } },
    ]),
    Finding.aggregate<SeverityRow>([
      { $match: { scanId: { $in: scanIds }, status: "open" } },
      { $group: { _id: "$severity", count: { $sum: 1 } } },
    ]),
    Finding.aggregate<TopIssueRow>([
      { $match: { scanId: { $in: scanIds }, status: "open" } },
      { $group: { _id: "$ruleId", title: { $first: "$title" }, count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 1 },
    ]),
  ]);

  const top = topRows[0];

  return res.status(200).json({
    totalScans: scanIds.length, // same as countDocuments, without an extra query
    open: toSeverityCounts(openRows),
    closed: toSeverityCounts(closedRows),
    topIssue: top ? { ruleId: top._id, title: top.title, count: top.count } : null,
  });
});

export default statsRouter;