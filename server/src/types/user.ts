/** Every role a user can have. Shared list, like SCAN_STATUSES. */
export const USER_ROLES = ["user", "admin"] as const;

/** "user" | "admin" */
export type UserRole = (typeof USER_ROLES)[number];
