import { isIP } from "node:net";
import * as z from "zod";
import { normalizeHost } from "../utils/allowlist.js";

const NOT_A_URL = "This is not a valid site URL.";

/**
 * Body of POST /admin/hosts.
 * Accepts "shop.com" or a full URL and turns it into a bare host ("shop.com").
 */
export const addHostSchema = z.object({
  host: z.string(NOT_A_URL).trim().max(2048)
    // "shop.com" has no protocol, and URLs can't be read without one
    .transform((value: string): string => (value.includes("://") ? value : `https://${value}`))
    .pipe(z.url({ protocol: /^https?$/, error: NOT_A_URL }))
    .transform(normalizeHost)
    // Needs a dot (so not "localhost") and must be a name, not an IP
    .refine((host: string): boolean => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) && isIP(host) === 0, NOT_A_URL),
});
