// client/src/app/(app)/scans/page.tsx
// TO READ: async SERVER component (no "use client").
//  - Runs on the Next server, so it uses the SERVER twin listScans (forwards cookies).
//  - Pagination lives in the URL (?page=2), so there is no useState / useEffect:
//    clicking "Next" is a normal Link navigation that re-renders this page.
//  - The (app)/layout.tsx guard already ran, so the user is logged in here.
import Link from "next/link";
import { listScans } from "@/api/server/scans";
import { formatDate } from "@/lib/format";
import { parsePage } from "@/lib/parsePage";
import StatusBadge from "@/components/scans/StatusBadge";
import type { ScanPage } from "@/types/scan";
import styles from "./page.module.css";
import { SCAN_TYPE_LABELS } from "@/types/scan";

const PAGE_SIZE = 10 as const;

/*
 * Next 15+: searchParams is a PROMISE, so it must be awaited.
 * Values are string | string[] | undefined because ?page=1&page=2 is legal.
 */
type ScansPageProps = {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** All scans of the logged-in user, newest first, 10 per page. */
export default async function ScansPage({ searchParams }: ScansPageProps): Promise<React.JSX.Element> {
  const { page: rawPage } = await searchParams;
  const page: number = parsePage(rawPage);

  // Errors (401, 500, network) are thrown as ApiError and caught by (app)/error.tsx.
  const { scans, hasNextPage }: ScanPage = await listScans(page, PAGE_SIZE);

  // Typed ?page=99 when there are only 2 pages: the API returns an empty list.
  const pastTheEnd: boolean = scans.length === 0 && page > 1;

  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Scans</h1>
          <p className={styles.sub}>All the scans you have run. Click a row for details.</p>
        </div>
        <Link href="/scans/new" className={styles.primary}>
          + New scan
        </Link>
      </div>

      {scans.length === 0 ? (
        <div className={styles.empty}>
          {pastTheEnd ? (
            <>
              <p>There are no scans on page {page}.</p>
              <Link href="/scans" className={styles.link}>
                Back to page 1 →
              </Link>
            </>
          ) : (
            <>
              <p>You haven’t run any scans yet.</p>
              <Link href="/scans/new" className={styles.link}>
                Run your first scan →
              </Link>
            </>
          )}
        </div>
      ) : (
        <div className={styles.card}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Site</th>
                <th scope="col">Status</th>
                <th scope="col" className={styles.num}>Critical / High</th>
                <th scope="col" className={styles.num}>Medium</th>
                <th scope="col" className={styles.num}>Low</th>
                <th scope="col">
                  <span className={styles.srOnly}>Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {scans.map((scan) => {
                const href = `/scans/${scan._id}`;
                const critHigh: number = scan.counts.critical + scan.counts.high;
                return (
                  /*
                   * A <tr> cannot be a link (an <a> around a <tr> is invalid HTML).
                   * So the SITE cell holds the real link, and CSS (.rowLink::after)
                   * stretches its click area over the whole row.
                   */
                  <tr key={scan._id} className={styles.row}>
                    <td>
                      <Link href={href} className={styles.rowLink}>
                        <span className={styles.site}>{scan.target}</span>
                      </Link>
                      <span className={`${styles.pill} ${styles[scan.type]}`}>
                        {SCAN_TYPE_LABELS[scan.type].label}
                      </span>
                      <time className={styles.date} dateTime={scan.createdAt}>
                        {formatDate(scan.createdAt)}
                      </time>
                    </td>
                    <td>
                      <StatusBadge status={scan.status} />
                    </td>
                    <td className={`${styles.num} ${critHigh > 0 ? styles.high : ""}`}>{critHigh}</td>
                    <td className={`${styles.num} ${scan.counts.medium > 0 ? styles.medium : ""}`}>
                      {scan.counts.medium}
                    </td>
                    <td className={`${styles.num} ${scan.counts.low > 0 ? styles.low : ""}`}>{scan.counts.low}</td>
                    <td className={styles.chevron} aria-hidden="true">
                      ›
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <nav className={styles.pager} aria-label="Pagination">
            <span className={styles.pageInfo}>Page {page}</span>
            <div className={styles.pagerLinks}>
              {/* Prev only from page 2 on; Next only when the API said there is more. */}
              {page > 1 && (
                <Link href={`/scans?page=${page - 1}`} className={styles.pagerLink}>
                  ‹ Previous
                </Link>
              )}
              {hasNextPage && (
                <Link href={`/scans?page=${page + 1}`} className={styles.pagerLink}>
                  Next ›
                </Link>
              )}
            </div>
          </nav>
        </div>
      )}
    </div>
  );
}
