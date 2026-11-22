import * as z from "zod";

export const createScanSchema = z.object({
  target: z.string().trim().max(2048).pipe(z.url({ protocol: /^https?$/ })),
  type: z.enum(["light", "heavy"]),
});

export type CreateScanInput = z.infer<typeof createScanSchema>;

export const findingStatusSchema = z.enum(["open", "closed", "ignored"]);

export const updateFindingSchema = z.object({
  status: findingStatusSchema,
}).strict(); // reject extra keys like scanId