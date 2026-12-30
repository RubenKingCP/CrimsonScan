// Server component: the code is fetched on the server, straight from GitHub,
// each time a finding is opened. CrimsonScan's database never holds the code.
import "server-only";
import { parseGithubPermalink, rawFileUrl, sliceLines } from "@/lib/githubCode";
import type { SnippetLine } from "@/lib/githubCode";
import styles from "./CodeSnippet.module.css";

type CodeSnippetProps = {
  /** The finding's GitHub permalink (pinned to a commit SHA). */
  readonly url: string;
  readonly startLine: number;
  readonly endLine: number;
};

/** Files bigger than this are not shown (Semgrep skips files over 1 MB too). */
const MAX_FILE_BYTES = 1_000_000;

/**
 * Loads the finding's lines. A file at a commit SHA never changes, so
 * "force-cache" lets Next keep it: opening the finding again costs nothing.
 * @returns The lines, or null if GitHub can't give them (deleted repo, rate limit...).
 */
async function loadLines(url: string, startLine: number, endLine: number): Promise<SnippetLine[] | null> {
  const link = parseGithubPermalink(url);
  if (link === null) return null;

  try {
    const res: Response = await fetch(rawFileUrl(link), {
      cache: "force-cache",
      redirect: "error",
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return null;
    if (Number(res.headers.get("content-length") ?? "0") > MAX_FILE_BYTES) return null;
    const source: string = await res.text();
    if (source.length > MAX_FILE_BYTES) return null;
    return sliceLines(source, startLine, endLine);
  } catch {
    return null; // timeout or network error: show the link only
  }
}

/** The lines of code a finding points at, with line numbers. React escapes the text, so code can't inject HTML. */
export default async function CodeSnippet({ url, startLine, endLine }: CodeSnippetProps): Promise<React.JSX.Element> {
  const lines: SnippetLine[] | null = await loadLines(url, startLine, endLine);

  if (lines === null || lines.length === 0) {
    return <p className={styles.note}>Could not load the code from GitHub. Use the link above to see it.</p>;
  }

  return (
    <pre className={styles.code} aria-label={`Lines ${startLine} to ${endLine}`}>
      {lines.map((line: SnippetLine) => (
        <span key={line.number} className={`${styles.line} ${line.hit ? styles.hit : ""}`}>
          <span className={styles.num} aria-hidden="true">
            {line.number}
          </span>
          <code>{line.text}</code>
        </span>
      ))}
    </pre>
  );
}
