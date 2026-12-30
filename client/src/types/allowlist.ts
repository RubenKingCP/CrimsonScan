/**
 * One row of GET /admin/allowlist. Must match AllowlistRow in server/src/routes/admin.ts.
 * - "env": comes from SCAN_ALLOWLIST on the server; it can't be deleted from the page.
 * - "db":  added from the admin page; createdAt arrives as an ISO string in JSON.
 */
export type AllowlistRow =
  | { readonly source: "env"; readonly hostname: string }
  | {
      readonly source: "db";
      readonly id: string;
      readonly hostname: string;
      readonly note: string | null;
      readonly createdAt: string;
    };

/** Body of GET /admin/allowlist. */
export type AllowlistResponse = { readonly hosts: readonly AllowlistRow[] };

/** Body of POST /admin/allowlist (201). */
export type AddHostResponse = { readonly id: string; readonly hostname: string };
