// client/src/components/scans/FindingList/FindingList.tsx
// TO READ: presentational SERVER component (no "use client": no state, no events).
// It only receives data as props from the page.
import Link from "next/link";
import { SEVERITY_LABEL, severityRank } from "@/lib/severity";
import type { Finding, FindingStatus } from "@/types/findings";
import styles from "./FindingList.module.css";

/*
 * Pick = only the fields this table really uses. The page can pass full
 * Finding objects (they have these fields and more), and the component
 * documents exactly what it depends on.
 */
type FindingRow = Pick<Finding, "_id" | "title" | "severity" | "status" | "url" | "filePath" | "lineNumber">;

type FindingListProps = {
  readonly scanId: string;
  readonly findings: readonly FindingRow[];
};

const STATUS_LABEL: Readonly<Record<FindingStatus, string>> = {
  open: "Open",
  closed: "Solved",
  ignored: "Ignored",
};

/** Website findings show the URL, code findings "file:line" (the full permalink is too long for a table). */
function whereText(f: FindingRow): string {
  if (f.filePath === undefined) return f.url;
  return f.lineNumber !== undefined ? `${f.filePath}:${f.lineNumber}` : f.filePath;
}

/** Table of a scan's findings, most severe first; each row opens the finding. */
export default function FindingList({ scanId, findings }: FindingListProps): React.JSX.Element {
  /*
   * Copy first ([...findings]) because sort() MUTATES the array, and props
   * must be treated as read-only. Tie-break: same severity -> by title A-Z.
   */
  const sorted: FindingRow[] = [...findings].sort(
    (a, b) => severityRank(a.severity) - severityRank(b.severity) || a.title.localeCompare(b.title),
  );

  return (
    <div className={styles.card}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Severity</th>
            <th scope="col">Problem</th>
            <th scope="col">Where</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((f) => (
            <tr key={f._id} className={styles.row}>
              <td>
                <span className={`${styles.sev} ${styles[f.severity] ?? ""}`}>{SEVERITY_LABEL[f.severity]}</span>
              </td>
              <td>
                {/* stretched link, same trick as the scans table */}
                <Link href={`/findings/${f._id}`} className={styles.rowLink}>
                  {f.title}
                </Link>
              </td>
              <td>
                <code className={styles.where}>{whereText(f)}</code>
              </td>
              <td>
                <span className={`${styles.status} ${styles[f.status] ?? ""}`}>{STATUS_LABEL[f.status]}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.foot}>
        {findings.length} {findings.length === 1 ? "finding" : "findings"} · Click one for the explanation and the fix.
      </p>
    </div>
  );
}
