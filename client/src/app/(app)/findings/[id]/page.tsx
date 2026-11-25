// client/src/app/(app)/findings/[id]/page.tsx
// Markup + CSS are complete. The DATA part is a skeleton: fill in the 4 TODOs.
// Inside (app)/ on purpose: the layout's session guard protects this page too.
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFinding } from "@/api/server/findings";
import { formatDate } from "@/lib/format";
import FindingStatusControl from "@/components/findings/FindingStatusControl";
import type { Finding } from "@/types/findings";
import styles from "./page.module.css";

type FindingPageProps = {
  readonly params: Promise<{ id: string }>;
};

/** "CWE-79" or "79" -> "79" (the number cwe.mitre.org expects). */
function cweNumber(cweId: string): string {
  return cweId.replace(/^CWE-/i, "");
}

/** One finding: what's wrong, how to fix it, where, and its status buttons. */
export default async function FindingPage({ params }: FindingPageProps) {
  // TODO 1: await params and take the id out of it
    const { id } = await params;
  // TODO 2: load the finding with the SERVER getFinding (typed Finding | null)
  const finding: Finding | null = await getFinding(id);

  // TODO 3: if there is no finding, show the 404 page
  // (after this line TS must know finding is not null)
  if (finding === null) {
    notFound();
  }

  // TODO 4: nothing to write, just understand it: the scan link comes from finding.scanId,
  // because this URL no longer contains the scan id.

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
            {finding.scanner === "zap" ? "OWASP ZAP" : "Nuclei"}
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
        <code className={styles.url}>{finding.url}</code>
        {finding.filePath !== undefined && (
          <p className={styles.file}>
            <code>
              {finding.filePath}
              {finding.lineNumber !== undefined ? `:${finding.lineNumber}` : ""}
            </code>
          </p>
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
