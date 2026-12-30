/** One numbered line of a snippet. Same shape as the client's SnippetLine. */
export type SnippetLine = {
    readonly number: number;
    readonly text: string;
    /** True for the lines the finding points at. */
    readonly hit: boolean;
};

/** Files bigger than this are not shown (Semgrep skips files over 1 MB too). */
export const MAX_SNIPPET_FILE_CHARS = 1_000_000;

/**
 * Cuts a finding's lines out of a file, with a few lines of context.
 * Only these lines leave the server: the rest of the private file is dropped here.
 *
 * @param source - The whole file.
 * @param start - First line of the finding (1-based).
 * @param end - Last line of the finding (1-based).
 * @param context - Extra lines above and below.
 * @returns The numbered lines (at most 30 hit lines).
 * @example
 * sliceLines("a\nb\nc\nd", 2, 2, 1); // lines 1-3, line 2 marked as hit
 */
export function sliceLines(source: string, start: number, end: number, context: number = 2): SnippetLine[] {
    const lines: readonly string[] = source.split(/\r?\n/);
    const last: number = Math.min(end, start + 29);
    const from: number = Math.max(1, start - context);
    const to: number = Math.min(lines.length, last + context);

    const out: SnippetLine[] = [];
    for (let n = from; n <= to; n += 1) {
        out.push({ number: n, text: lines[n - 1] ?? "", hit: n >= start && n <= last });
    }
    return out;
}
