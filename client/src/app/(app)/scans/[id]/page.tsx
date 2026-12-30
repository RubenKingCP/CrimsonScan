// client/src/app/(app)/scans/[id]/page.tsx
// TO READ: async SERVER component = the DATA OWNER of this page.
//  - [id] folder = dynamic segment; Next passes it in `params` (a Promise, so await it).
//  - getScan returns null on 404 -> notFound() shows the 404 page.
//  - While the scan runs, <ScanPoller> (client) calls router.refresh(), which
//    re-runs THIS function on the server and streams the new HTML. No client state.
import Link from "next/link";
import { notFound } from "next/navigation";
import { getScan, listCodeScans } from "@/api/server/scans";
import { formatDate } from "@/lib/format";
import StatusBadge from "@/components/scans/StatusBadge";
import FindingList from "@/components/scans/FindingList";
import ScanPoller from "@/components/scans/ScanPoller";
import DeleteScanButton from "@/components/scans/DeleteScanButton";
import LinkCodeForm from "@/components/scans/LinkCodeForm";
import type { ScanDetails, ScanListRow, ScanStatus } from "@/types/scan";
import type { SeverityCounts } from "@/types/stats";
import styles from "./page.module.css";
import { SCAN_TYPE_LABELS } from "@/types/scan";

type ScanDetailPageProps = {
  readonly params: Promise<{ id: string }>;
};

/* Statuses where the scan is still working -> keep polling. */
const ACTIVE_STATUSES: readonly ScanStatus[] = ["pending", "in_progress"];

/** One scan: header, severity counts, solved progress and its findings. */
export default async function ScanDetailPage({ params }: ScanDetailPageProps): Promise<React.JSX.Element> {
  const { id } = await params;

  const data: ScanDetails | null = await getScan(id);
  if (data === null) notFound(); // notFound() THROWS (return type never), so TS knows data is not null below

  const { scan, findings } = data; // envelope: { scan, findings }
  const active: boolean = ACTIVE_STATUSES.includes(scan.status);

  // The server already stores per-severity counts on the scan document.
  const counts: SeverityCounts = scan.counts;
  const total: number = findings.length;
  const closed: number = findings.filter((f) => f.status === "closed").length;
  const solvedPct: number = total > 0 ? Math.round((closed / total) * 100) : 0;

  // Finished website scans with findings can be linked to a code scan of the site's repo.
  const canLink: boolean = scan.type !== "code" && scan.status === "completed" && total > 0;
  const codeScans: readonly ScanListRow[] = canLink ? await listCodeScans() : [];

  return (
    <div className={styles.page}>
      <ScanPoller active={active} />

      <nav className={styles.crumbs} aria-label="Breadcrumb">
        <Link href="/scans">Scans</Link> / <span>{scan.target}</span>
      </nav>

      <div className={styles.head}>
        <div className={styles.headText}>
          <h1 className={styles.title}>
            <span className={styles.target}>{scan.target}</span>
            <span className={`${styles.pill} ${styles[scan.type]}`}>
              {SCAN_TYPE_LABELS[scan.type].label}
            </span>
            <StatusBadge status={scan.status} />
          </h1>
          <p className={styles.meta}>
            Created <time dateTime={scan.createdAt}>{formatDate(scan.createdAt)}</time>
            {/* startedAt / finishedAt are optional (?): only render them when the server sent them */}
            {scan.startedAt !== undefined && (
              <>
                {" · "}started <time dateTime={scan.startedAt}>{formatDate(scan.startedAt)}</time>
              </>
            )}
            {scan.finishedAt !== undefined && (
              <>
                {" · "}finished <time dateTime={scan.finishedAt}>{formatDate(scan.finishedAt)}</time>
              </>
            )}
            {/* Code scans: the exact commit that was read, so results match the code they point at. */}
            {scan.repo?.sha !== undefined && (
              <>
                {" · "}commit{" "}
                <a href={`${scan.target}/tree/${scan.repo.sha}`} target="_blank" rel="noopener noreferrer">
                  <code>{scan.repo.sha.slice(0, 7)}</code>
                </a>
              </>
            )}
          </p>
        </div>
        <DeleteScanButton scanId={scan._id} disabled={active} />
      </div>

      {scan.status === "failed" && (
        <p className={styles.failed} role="alert">
          This scan failed{scan.error !== undefined ? `: ${scan.error}` : "."} Try running it again.
        </p>
      )}

      {active && (
        <p className={styles.running} role="status">
          Scanning… this page updates by itself.
        </p>
      )}

      <div className={styles.stats}>
        <div className={styles.stat}>
          <b className={styles.high}>{counts.critical + counts.high}</b> Critical / High
        </div>
        <div className={styles.stat}>
          <b className={styles.medium}>{counts.medium}</b> Medium
        </div>
        <div className={styles.stat}>
          <b className={styles.low}>{counts.low}</b> Low
        </div>
        <div className={styles.stat}>
          <b className={styles.ok}>
            {closed}/{total}
          </b>{" "}
          solved
          <div
            className={styles.bar}
            role="progressbar"
            aria-valuenow={solvedPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${solvedPct}% solved`}
          >
            <span style={{ width: `${solvedPct}%` }} />
          </div>
        </div>
      </div>

      {canLink && <LinkCodeForm scanId={scan._id} codeScans={codeScans} linkedCodeScanId={scan.linkedCodeScanId} />}

      {total > 0 ? (
        <FindingList scanId={scan._id} findings={findings} />
      ) : (
        !active && (
          <div className={styles.empty}>
            {scan.status === "failed" ? "No findings were saved." : "No problems found. Clean ✓"}
          </div>
        )
      )}
    </div>
  );
}
