// client/src/components/scans/FindingList/FindingList.tsx
// TO READ: presentational SERVER component (no "use client": no state, no events).
// It only receives data as props from the page.
// Identical findings (same check at many URLs) are folded into ONE row; the
// URLs open with a native <details>, so no client JavaScript is needed.
import Link from "next/link";
import { SEVERITY_LABEL, severityRank } from "@/lib/severity";
import { groupFindings, type FindingGroup } from "@/lib/groupFindings";
import type { Finding, FindingStatus } from "@/types/findings";
import styles from "./FindingList.module.css";

/*
 * Pick = only the fields this table really uses. The page can pass full
 * Finding objects (they have these fields and more), and the component
 * documents exactly what it depends on.
 */
type FindingRow = Pick<Finding, "_id" | "ruleId" | "title" | "severity" | "status" | "url">;

type FindingListProps = {
  readonly scanId: string;
  readonly findings: readonly FindingRow[];
};

const STATUS_LABEL: Readonly<Record<FindingStatus, string>> = {
  open: "Open",
  closed: "Solved",
  ignored: "Ignored",
};

/** Order the status summary is written in ("2 open · 1 solved"). */
const STATUS_ORDER = ["open", "closed", "ignored"] as const satisfies readonly FindingStatus[];

/** One status pill, shared by single rows and the URLs inside a group. */
function StatusPill({ status }: { readonly status: FindingStatus }): React.JSX.Element {
  return <span className={`${styles.status} ${styles[status] ?? ""}`}>{STATUS_LABEL[status]}</span>;
}

/** Status cell of a group: one pill if every member agrees, else "2 open · 1 solved". */
function GroupStatus({ group }: { readonly group: FindingGroup<FindingRow> }): React.JSX.Element {
  const present: FindingStatus[] = STATUS_ORDER.filter((s) => group.statusCounts[s] > 0);
  const [only] = present;
  if (present.length === 1 && only !== undefined) return <StatusPill status={only} />;

  return (
    <span className={styles.statusMix}>
      {present.map((s) => `${group.statusCounts[s]} ${STATUS_LABEL[s].toLowerCase()}`).join(" · ")}
    </span>
  );
}

/** A group with a single member: the same row as before grouping existed. */
function SingleRow({ finding }: { readonly finding: FindingRow }): React.JSX.Element {
  return (
    <tr className={styles.row}>
      <td>
        <span className={`${styles.sev} ${styles[finding.severity] ?? ""}`}>{SEVERITY_LABEL[finding.severity]}</span>
      </td>
      <td>
        {/* stretched link, same trick as the scans table */}
        <Link href={`/findings/${finding._id}`} className={styles.rowLink}>
          {finding.title}
        </Link>
      </td>
      <td>
        <code className={styles.where}>{finding.url}</code>
      </td>
      <td>
        <StatusPill status={finding.status} />
      </td>
    </tr>
  );
}

/*
 * A group with several members. No stretched link here: the row holds several
 * links (one per URL) plus the <summary> toggle, and a link covering the whole
 * row would swallow those clicks.
 */
function GroupRow({ group }: { readonly group: FindingGroup<FindingRow> }): React.JSX.Element {
  const [first] = group.findings;
  const count: number = group.findings.length;

  return (
    <tr className={styles.row}>
      <td>
        <span className={`${styles.sev} ${styles[group.severity] ?? ""}`}>{SEVERITY_LABEL[group.severity]}</span>
      </td>
      <td>
        {/* every member shares the explanation, so the title opens the first one */}
        <Link href={`/findings/${first._id}`} className={styles.groupLink}>
          {group.title}
        </Link>{" "}
        <span className={styles.count} aria-label={`found in ${count} places`}>
          ×{count}
        </span>
      </td>
      <td>
        <details className={styles.places}>
          <summary>{count} places</summary>
          <ul className={styles.placeList}>
            {group.findings.map((f) => (
              <li key={f._id}>
                <Link href={`/findings/${f._id}`} className={styles.placeLink}>
                  <code className={styles.where}>{f.url}</code>
                </Link>
                <StatusPill status={f.status} />
              </li>
            ))}
          </ul>
        </details>
      </td>
      <td>
        <GroupStatus group={group} />
      </td>
    </tr>
  );
}

/** Table of a scan's findings, most severe first; identical ones share one row. */
export default function FindingList({ findings }: FindingListProps): React.JSX.Element {
  /*
   * Copy first ([...findings]) because sort() MUTATES the array, and props
   * must be treated as read-only. Tie-break: same severity -> by title A-Z.
   * Sorting BEFORE grouping is enough: groupFindings keeps first-seen order.
   */
  const sorted: FindingRow[] = [...findings].sort(
    (a, b) => severityRank(a.severity) - severityRank(b.severity) || a.title.localeCompare(b.title),
  );
  const groups: FindingGroup<FindingRow>[] = groupFindings(sorted);
  const problems: number = groups.length;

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
          {groups.map((g) =>
            g.findings.length === 1 ? <SingleRow key={g.key} finding={g.findings[0]} /> : <GroupRow key={g.key} group={g} />,
          )}
        </tbody>
      </table>
      <p className={styles.foot}>
        {findings.length} {findings.length === 1 ? "finding" : "findings"}
        {problems !== findings.length && ` in ${problems} ${problems === 1 ? "problem" : "problems"}`} · Click one for the
        explanation and the fix.
      </p>
    </div>
  );
}
