/** What a user may do. Set by the server only. */
export type UserRole = "user" | "admin";

export type User = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  /** Only GET /auth/me sends it. Hides links; the server does the real check. */
  role?: UserRole;
};
