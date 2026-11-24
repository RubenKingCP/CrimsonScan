import { apiFetch, apiFetchRequired } from "@/api/client";
import type { User } from "@/types/user";

/** Response of GET /auth/me. */
type MeResponse = { readonly user: User };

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