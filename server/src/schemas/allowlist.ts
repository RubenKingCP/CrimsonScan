import * as z from "zod";

/** A bare hostname with at least one dot: no scheme, port, path or wildcard. */
export const HOSTNAME_PATTERN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/**
 * Body of POST /admin/allowlist.
 * The hostname is normalized the same way as scan targets (lowercase, no trailing dot),
 * so what is stored always matches what isTargetAllowed looks up.
 */
export const addAllowedHostSchema = z.object({
  hostname: z
    .string()
    .trim()
    .toLowerCase()
    .transform((value: string): string => (value.endsWith(".") ? value.slice(0, -1) : value))
    .pipe(
      z
        .string()
        .max(253, "Hostname is too long.")
        .regex(HOSTNAME_PATTERN, "Enter a bare hostname like shop.example.com (no https:// or path)."),
    ),
  note: z.string().trim().max(200, "Note is too long.").optional(),
}).strict(); // reject extra keys like addedBy (mass assignment)
