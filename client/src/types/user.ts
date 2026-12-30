/** Every role an account can have. Must match the server's USER_ROLES. */
export const USER_ROLES = ["user", "admin"] as const;

/** "user" | "admin" (derived from USER_ROLES, never written twice) */
export type UserRole = (typeof USER_ROLES)[number];

/**
 * The logged-in user, as GET /auth/me returns it.
 * `role` is optional so an older API (without the field) still type-checks: treat a missing role as "user".
 * It only decides what the UI shows; the API checks the role again on every admin request.
 */
export type User = {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly role?: UserRole;
};

/**
 * True when the UI should show admin pages and links for this user.
 * @param user - The logged-in user, or null when nobody is logged in.
 * @returns true only for role "admin".
 * @example
 * isAdmin({ id: "1", name: "Ann", email: "a@b.c", emailVerified: true, role: "admin" }); // true
 * isAdmin(null); // false
 */
export function isAdmin(user: User | null): boolean {
  return user?.role === "admin";
}
