import { apiFetch, apiFetchRequired } from "@/api/client";
import type { LoginInput, SignupInput } from "@/types/auths";
import type { User } from "@/types/user";

/** Response of GET /auth/me. */
export type MeResponse = { readonly user: User };

/**
 * Loads the logged-in user from the session cookie.
 * @returns The current user.
 * @throws {ApiError} 401 if not logged in (no or expired session).
 */
export async function getMe(): Promise<User> {
  const { user } = await apiFetchRequired<MeResponse>("/auth/me");
  return user;
}

/**
 * Logs out: the server destroys the session and clears the cookie.
 * Resolves when the server answers 204.
 */
export async function logout(): Promise<void> {
  await apiFetch("/auth/logout", { method: "POST" });
}

/** 
 * Signs up a new user.
 * @param SignupInput The user's signup information.
 * @returns A promise that resolves when the signup is complete.
 * @throws {ApiError} If the signup fails.
 */
export async function signup(input : SignupInput): Promise<void> {
  await apiFetch("/auth/signup", {
    method: "POST",
    body: { name: input.name, email: input.email, password: input.password }
  })
}

/**
 * Logs a user in. On success the server sets the session cookie.
 * @param input - Email (already trimmed by the form) and password.
 * @returns Resolves when the login succeeded.
 * @throws {ApiError} 401 if the email or password is wrong, 403 if the email isn't verified yet.
 */
export async function login(input: LoginInput): Promise<void> {
  await apiFetch("/auth/login", { method: "POST", body: input });
}

/** 
 * Verify email
 */
export async function verifyEmail(token: string): Promise<void> {
  await apiFetch("/auth/verify-email", {
        method: "POST",
        body: { token },
      });
}

/** 
 * Resend verification email
 */
export async function resendVerificationEmail(email: string): Promise<void> {
  await apiFetch("/auth/resend-verification", {
        method: "POST",
        body: { email },
      });
}

/** 
 * Reset password
 */
export async function resetPassword(token: string, password: string): Promise<void> {
  await apiFetch("/auth/reset-password", {
        method: "POST",
        body: { token, newPassword: password },
      });
}

/**
 * Send reset password email
 */
export async function sendResetPasswordEmail(email: string): Promise<void> {
  await apiFetch("/auth/forgot-password", {
        method: "POST",
        body: { email },
      });
}