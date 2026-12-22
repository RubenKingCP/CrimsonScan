import * as z from "zod";

export const signupSchema = z.object({
    name: z.string().trim().nonempty().max(60),
    email: z.string().max(256).trim().toLowerCase().pipe(z.email()),
    password: z.string().nonempty().min(10).max(72),
})

export const loginSchema = z.object({
    email: z.string().max(256).trim().toLowerCase().pipe(z.email()),
    password: z.string().nonempty().max(72)
})

export const tokenSchema = z.object({
  token: z.string().trim().regex(/^[a-f0-9]{64}$/, "Invalid or expired link."),
});

export const emailSchema = z.object({
    email: z.string().max(256).trim().toLowerCase().pipe(z.email())
})

export const passwordResetSchema = z.object({
    token: z.string().trim().regex(/^[a-f0-9]{64}$/, "Invalid or expired link."),
    newPassword: z.string().nonempty().min(10).max(72),
}) 