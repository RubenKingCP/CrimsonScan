// client/src/app/(app)/findings/[id]/page.tsx
// Markup + CSS are complete. The DATA part is a skeleton: fill in the 4 TODOs.
// Inside (app)/ on purpose: the layout's session guard protects this page too.
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFindingDetails, type FindingDetails } from "@/api/server/findings";
import { formatDate } from "@/lib/format";
import FindingStatusControl from "@/components/findings/FindingStatusControl";
import CodeSnippet from "@/components/findings/CodeSnippet";
import type { Finding, ScannerType } from "@/types/findings";
import styles from "./page.module.css";

type FindingPageProps = {
  readonly params: Promise<{ id: string }>;
};

/** "CWE-79" or "79" -> "79" (the number cwe.mitre.org expects). */
function cweNumber(cweId: string): string {
  return cweId.replace(/^CWE-/i, "");
}

/** Display name per tool. `satisfies` fails the build if a scanner is added without a name. */
const SCANNER_LABEL = {
  nuclei: "Nuclei",
  zap: "OWASP ZAP",
  semgrep: "Semgrep",
} as const satisfies Record<ScannerType, string>;

/** "app/x.js:32" or "app/x.js:32-34". */
function fileLocation(filePath: string, start: number | undefined, end: number | undefined): string {
  if (start === undefined) return filePath;
  return end !== undefined && end > start ? `${filePath}:${start}-${end}` : `${filePath}:${start}`;
}

/** One finding: what's wrong, how to fix it, where, and its status buttons. */
export default async function FindingPage({ params }: FindingPageProps) {
  const { id } = await params;
  const details: FindingDetails | null = await getFindingDetails(id);

  // (after this line TS must know details is not null)
  if (details === null) {
    notFound();
  }
  const finding: Finding = details.finding;
  return (
    <div className={styles.page}>
      <nav className={styles.crumbs} aria-label="Breadcrumb">
        <Link href="/scans">Scans</Link> / <Link href={`/scans/${finding.scanId}`}>Scan</Link> /{" "}
        <span>Finding</span>
      </nav>

      <header className={styles.head}>
        <div className={styles.headText}>
          <span className={`${styles.sev} ${styles[finding.severity] ?? ""}`}>{finding.severity}</span>
          <h1 className={styles.title}>{finding.title}</h1>
          <p className={styles.meta}>
            Found <time dateTime={finding.createdAt}>{formatDate(finding.createdAt)}</time>
            {" · "}
            {SCANNER_LABEL[finding.scanner]}
            {" · "}
            <code className={styles.rule}>{finding.ruleId}</code>
          </p>
        </div>
        <FindingStatusControl findingId={finding._id} status={finding.status} />
      </header>

      <section className={styles.card}>
        <h2 className={styles.h2}>What’s wrong</h2>
        <p className={styles.text}>{finding.description}</p>
      </section>

      {finding.recommendation !== undefined && (
        <section className={styles.card}>
          <h2 className={styles.h2}>How to fix it</h2>
          <p className={styles.text}>{finding.recommendation}</p>
        </section>
      )}

      <section className={styles.card}>
        <h2 className={styles.h2}>Where</h2>
        {finding.filePath !== undefined ? (
          <>
            {/* Code finding: file + lines, a link to the exact commit on GitHub, and the lines themselves. */}
            <a className={styles.ext} href={finding.url} target="_blank" rel="noopener noreferrer">
              <code>{fileLocation(finding.filePath, finding.lineNumber, finding.endLineNumber)}</code> on GitHub ↗
            </a>
            {finding.lineNumber !== undefined && (
              <CodeSnippet
                findingId={finding._id}
                source={details.repoSource ?? "public"}
                url={finding.url}
                startLine={finding.lineNumber}
                endLine={finding.endLineNumber ?? finding.lineNumber}
              />
            )}
          </>
        ) : (
          <code className={styles.url}>{finding.url}</code>
        )}
      </section>

      {finding.cweId !== undefined && (
        <section className={styles.card}>
          <h2 className={styles.h2}>Learn more</h2>
          <a
            className={styles.ext}
            href={`https://cwe.mitre.org/data/definitions/${cweNumber(finding.cweId)}.html`}
            target="_blank"
            rel="noopener noreferrer"
          >
            CWE-{cweNumber(finding.cweId)} on cwe.mitre.org ↗
          </a>
        </section>
      )}
    </div>
  );
}
