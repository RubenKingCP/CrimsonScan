import * as z from "zod";
import { SCAN_TYPES } from "../types/scan.js";

/**
 * Body of POST /scans.
 * - target: absolute http(s) URL, max 2048 chars. SSRF + allowlist checks run AFTER this
 *           (for type "code": parseGithubRepo runs after this instead).
 * - type:   one of SCAN_TYPES ("light" | "standard" | "code"); missing -> "light".
 */
export const createScanSchema = z.object({
  target: z.string().trim().max(2048).pipe(z.url({ protocol: /^https?$/ })),
  // Same list as the Mongoose enum and the client, so they can never drift apart.
  type: z.enum(SCAN_TYPES).default("light"),
});

/** Parsed POST /scans body (type is always set thanks to .default()). */
export type CreateScanInput = z.infer<typeof createScanSchema>;

/** Statuses a user can give a finding. */
export const findingStatusSchema = z.enum(["open", "closed", "ignored"]);

/** Body of PATCH /findings/:id. Only the status can change. */
export const updateFindingSchema = z.object({
  status: findingStatusSchema,
}).strict(); // reject extra keys like scanId (mass assignment)

/**
 * Query of GET /scans.
 * Query params arrive as strings, so z.coerce turns "2" into 2.
 * page is capped at 50 -> with limit 10 the last 500 scans are reachable (fine for MVP).
 */
export const listScansQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(50).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  // Optional filter, e.g. ?type=code for the "link to code" picker.
  type: z.enum(SCAN_TYPES).optional(),
});

/** Body of POST /scans/:scanId/code-link: which code scan to link the website findings to. */
export const codeLinkSchema = z.object({
  codeScanId: z.string().regex(/^[a-f0-9]{24}$/i, "Pick a code scan."),
}).strict();