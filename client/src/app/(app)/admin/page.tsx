// client/src/app/(app)/admin/page.tsx
// Async SERVER component: the admin's scan allowlist.
//  - The (app)/layout.tsx guard already ran, so the user is logged in and verified.
//  - Non-admins get notFound() (404, not 403), so the page doesn't reveal that it exists.
//  - This check is only for the UI: Express checks the role again (requireAdmin) on every call.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMe } from "@/api/server/auth";
import { listAllowlist } from "@/api/server/admin";
import { ApiError } from "@/api/error";
import AddHostForm from "@/components/admin/AddHostForm";
import RemoveHostButton from "@/components/admin/RemoveHostButton";
import { formatDate } from "@/lib/format";
import type { AllowlistRow } from "@/types/allowlist";
import { isAdmin } from "@/types/user";
import styles from "./page.module.css";

/**
 * Page title, only for admins: a fixed `metadata` export would put "Scan allowlist"
 * in the <title> of the 404 page too and reveal that /admin exists.
 * @returns The tab title.
 */
export async function generateMetadata(): Promise<Metadata> {
  const user = await getMe(); // cache(): the same fetch as the page below
  return { title: isAdmin(user) ? "Admin · Scan allowlist" : "Not found · CrimsonScan" };
}

/**
 * Fetches the allowlist, turning the API's 403 into a 404 page.
 * @returns The rows, sorted by hostname by the API.
 * @throws {ApiError} Any other failure, caught by (app)/error.tsx.
 */
async function loadRows(): Promise<readonly AllowlistRow[]> {
  try {
    return await listAllowlist();
  } catch (err: unknown) {
    // The role changed in the DB after getMe(): behave as if the page didn't exist
    if (err instanceof ApiError && err.status === 403) notFound();
    throw err;
  }
}

/**
 * Admin page: add and remove the hosts that users may scan.
 * @returns The page.
 * @example
 * // Route: /admin (only for users whose role is "admin" in MongoDB)
 */
export default async function AdminPage(): Promise<React.JSX.Element> {
  const user = await getMe();
  if (!isAdmin(user)) notFound();

  const rows: readonly AllowlistRow[] = await loadRows();
  const stored: number = rows.filter((row: AllowlistRow): boolean => row.source === "db").length;

  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <h1 className={styles.title}>Scan allowlist</h1>
        <p className={styles.sub}>
          Users can only scan the hosts listed here. Changes apply to the next scan, no redeploy needed.
        </p>
      </div>

      <AddHostForm />

      {rows.length === 0 ? (
        <div className={styles.empty}>
          <p>The allowlist is empty, so nobody can start a scan.</p>
        </div>
      ) : (
        <div className={styles.card}>
          <table className={styles.table}>
            <caption className={styles.caption}>
              {rows.length} {rows.length === 1 ? "host" : "hosts"} · {stored} added here,{" "}
              {rows.length - stored} from the server config
            </caption>
            <thead>
              <tr>
                <th scope="col">Hostname</th>
                <th scope="col">Note</th>
                <th scope="col">Source</th>
                <th scope="col">Added</th>
                <th scope="col">
                  <span className={styles.srOnly}>Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row: AllowlistRow) =>
                // The union's `source` tells TS which fields exist on each row
                row.source === "env" ? (
                  <tr key={`env:${row.hostname}`}>
                    <td className={styles.host}>{row.hostname}</td>
                    <td className={styles.muted}>—</td>
                    <td>
                      <span className={`${styles.pill} ${styles.env}`}>Server config</span>
                    </td>
                    <td className={styles.muted}>—</td>
                    <td className={styles.actions}>
                      <span className={styles.muted} title="Edit SCAN_ALLOWLIST in server/.env to change it.">
                        Fixed
                      </span>
                    </td>
                  </tr>
                ) : (
                  <tr key={row.id}>
                    <td className={styles.host}>{row.hostname}</td>
                    <td className={row.note === null ? styles.muted : undefined}>{row.note ?? "—"}</td>
                    <td>
                      <span className={`${styles.pill} ${styles.db}`}>Admin page</span>
                    </td>
                    <td>
                      <time dateTime={row.createdAt}>{formatDate(row.createdAt)}</time>
                    </td>
                    <td className={styles.actions}>
                      <RemoveHostButton id={row.id} hostname={row.hostname} />
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
