// Server component: the code is fetched on the server each time a finding is opened.
// Public repos: straight from GitHub. Private repos: from our API, which reads it through
// the GitHub App. CrimsonScan's database never holds the code.
import "server-only";
import { parseGithubPermalink, rawFileUrl, sliceLines } from "@/lib/githubCode";
import type { SnippetLine } from "@/lib/githubCode";
import { getPrivateCodeLines } from "@/api/server/findings";
import { ApiError } from "@/api/error";
import type { RepoSource } from "@/types/findings";
import styles from "./CodeSnippet.module.css";

type CodeSnippetProps = {
  /** The finding's id, used for private repos. */
  readonly findingId: string;
  /** The finding's GitHub permalink (pinned to a commit SHA). */
  readonly url: string;
  readonly startLine: number;
  readonly endLine: number;
  /** "app" = private repo: the lines come from our API, never from a public URL or a cache. */
  readonly source: RepoSource;
};

/** Lines, or the reason they can't be shown (a message from our API for private repos). */
type LoadResult = { readonly lines: readonly SnippetLine[] } | { readonly error: string };

const PUBLIC_ERROR = "Could not load the code from GitHub. Use the link above to see it." as const;

/** Private repo: our API checks access again and sends only the lines around the finding. */
async function loadPrivateLines(findingId: string): Promise<LoadResult> {
  try {
    return { lines: await getPrivateCodeLines(findingId) };
  } catch (err: unknown) {
    return { error: err instanceof ApiError ? err.message : PUBLIC_ERROR };
  }
}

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
export default async function CodeSnippet({
  findingId,
  url,
  startLine,
  endLine,
  source,
}: CodeSnippetProps): Promise<React.JSX.Element> {
  const result: LoadResult =
    source === "app"
      ? await loadPrivateLines(findingId)
      : { lines: (await loadLines(url, startLine, endLine)) ?? [] };

  if ("error" in result || result.lines.length === 0) {
    return <p className={styles.note}>{"error" in result ? result.error : PUBLIC_ERROR}</p>;
  }
  const lines: readonly SnippetLine[] = result.lines;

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
