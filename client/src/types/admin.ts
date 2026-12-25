/** A host added by an admin (JSON: ids and dates are strings). */
export type AllowedHost = {
  readonly _id: string;
  readonly hostName: string;
  readonly createdAt: string;
};

/** Response of GET /admin/hosts. */
export type AllowedHosts = {
  /** From the database: can be removed. */
  readonly hosts: readonly AllowedHost[];
  /** From the server's settings: cannot be removed here. */
  readonly fixedHosts: readonly string[];
};
