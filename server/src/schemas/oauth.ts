import * as z from "zod";


export const googleTokenResponseSchema = z.object({id_token: z.string()});
/**
 * The part of GitHub's token response we use. GitHub answers 200 even when the
 * exchange fails (then with `error` instead of `access_token`), so the shape is checked.
 *
 * @example
 * const parsed = githubTokenResponseSchema.safeParse(await res.json());
 * if (parsed.success) console.log(parsed.data.access_token);
 */
export const githubTokenResponseSchema = z.object({ access_token: z.string().min(1) });
