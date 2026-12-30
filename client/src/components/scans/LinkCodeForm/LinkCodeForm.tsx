// CLIENT component: a select + button that links this website scan's findings
// to one of the user's code scans, then refreshes the server page.
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { linkScanToCode } from "@/api/scans";
import { ApiError } from "@/api/error";
import type { CodeLinkResponse, ScanListRow } from "@/types/scan";
import styles from "./LinkCodeForm.module.css";

type LinkCodeFormProps = {
  readonly scanId: string;
  /** The user's completed code scans, newest first (loaded by the server page). */
  readonly codeScans: readonly ScanListRow[];
  /** The code scan this scan is linked to now, if any. */
  readonly linkedCodeScanId?: string | undefined;
};

/** "https://github.com/OWASP/NodeGoat" -> "OWASP/NodeGoat". */
function repoName(target: string): string {
  return target.replace(/^https:\/\/github\.com\//, "");
}

/** "Link findings to code": pick a code scan of the site's repo and link. */
export default function LinkCodeForm({ scanId, codeScans, linkedCodeScanId }: LinkCodeFormProps): React.JSX.Element {
  const router = useRouter();
  const first: string = linkedCodeScanId ?? codeScans[0]?._id ?? "";
  const [codeScanId, setCodeScanId] = useState<string>(first);
  const [loading, setLoading] = useState<boolean>(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const result: CodeLinkResponse = await linkScanToCode(scanId, codeScanId);
      setMessage(`${result.linkedFindings} of ${result.totalFindings} findings point to code. Open a finding to see where.`);
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : "Could not link the code. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (codeScans.length === 0) {
    return (
      <p className={styles.note}>
        Run a <b>Code</b> scan of this site&apos;s GitHub repo to see which lines may cause these findings.
      </p>
    );
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <label className={styles.label} htmlFor="code-scan">
        Link findings to code
      </label>
      <select
        id="code-scan"
        className={styles.select}
        value={codeScanId}
        onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setCodeScanId(e.target.value)}
        disabled={loading}
      >
        {codeScans.map((s: ScanListRow) => (
          <option key={s._id} value={s._id}>
            {repoName(s.target)}
          </option>
        ))}
      </select>
      <button type="submit" className={styles.button} disabled={loading || codeScanId === ""}>
        {loading ? "Linking…" : linkedCodeScanId !== undefined ? "Link again" : "Link"}
      </button>
      {message !== null && (
        <p className={styles.ok} role="status">
          {message}
        </p>
      )}
      {error !== null && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
