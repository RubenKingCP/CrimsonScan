import * as z from "zod";

/** Params of DELETE /github-app/installations/:installationId (GitHub ids are positive integers). */
export const installationIdParamSchema = z.object({
    installationId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

/**
 * A GitHub owner or repo name as GitHub allows it: letters, digits, "-", "_", ".".
 * Blocks "/", "?", "#" and ".." so the value can never change the API path it is put in.
 */
const githubName = z.string().trim().min(1).max(100)
    .regex(/^[A-Za-z0-9_.-]+$/, "Invalid GitHub name")
    .refine((v: string): boolean => v !== "." && v !== "..", "Invalid GitHub name");

/** A private repository picked for a code scan. */
export const privateRepoSchema = z.object({
    owner: githubName,
    repo: githubName,
});

/** Parsed private repo choice. */
export type PrivateRepoInput = z.infer<typeof privateRepoSchema>;
