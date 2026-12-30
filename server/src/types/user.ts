/** Every role an account can have. Only "admin" may manage the scan allowlist. */
export const USER_ROLES = ["user", "admin"] as const;

/** One of USER_ROLES. */
export type UserRole = (typeof USER_ROLES)[number];
