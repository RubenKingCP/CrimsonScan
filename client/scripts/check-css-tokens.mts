// client/scripts/check-css-tokens.mts
// Fails when a CSS Module uses a raw colour or font size instead of a token
// from src/styles/variables.css, so a later redesign only has to edit that file.
// Run: npm run lint   (Node 22.18+ runs .mts files directly)
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

/** One rule: what a raw value looks like and which tokens to use instead. */
type Rule = { readonly name: string; readonly pattern: RegExp; readonly hint: string };

/** One broken line found in a module. */
type Problem = { readonly file: string; readonly line: number; readonly text: string; readonly hint: string };

const RULES: readonly Rule[] = [
  { name: "hex colour", pattern: /#[0-9a-fA-F]{3,8}\b/, hint: "use a colour token, e.g. var(--muted)" },
  { name: "rgb colour", pattern: /\brgba?\(/, hint: "use a colour or shadow token, e.g. var(--shadow-sm)" },
  { name: "font size", pattern: /font-size:\s*[0-9.]+(px|rem|em)/, hint: "use a type token, e.g. var(--text-sm)" },
];

const SRC_DIR: string = join(import.meta.dirname, "..", "src");

/**
 * Lists every `*.module.css` file under a folder, recursively.
 * @param dir - Folder to search.
 * @returns Absolute paths of the CSS Modules found.
 * @example
 * listModules("src"); // ["/…/src/app/page.module.css", …]
 */
export function listModules(dir: string): readonly string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((path: string): boolean => path.endsWith(".module.css"))
    .map((path: string): string => join(dir, path));
}

/**
 * Finds raw colours and font sizes in one CSS file. Comments are ignored.
 * @param file - Path shown in the report.
 * @param css - The file's text.
 * @returns One entry per line that breaks a rule.
 * @example
 * findProblems("a.module.css", ".x { color: #fff; }");
 * // [{ file: "a.module.css", line: 1, text: ".x { color: #fff; }", hint: "use a colour token, …" }]
 */
export function findProblems(file: string, css: string): readonly Problem[] {
  const withoutComments: string = css.replace(/\/\*[\s\S]*?\*\//g, (comment: string): string =>
    comment.replace(/[^\n]/g, " "), // keep line numbers
  );
  return withoutComments.split("\n").flatMap((text: string, index: number): readonly Problem[] =>
    RULES.filter((rule: Rule): boolean => rule.pattern.test(text)).map(
      (rule: Rule): Problem => ({ file, line: index + 1, text: text.trim(), hint: rule.hint }),
    ),
  );
}

const problems: readonly Problem[] = listModules(SRC_DIR).flatMap((path: string): readonly Problem[] =>
  findProblems(relative(process.cwd(), path), readFileSync(path, "utf8")),
);

for (const p of problems) console.error(`${p.file}:${p.line}  ${p.text}  -> ${p.hint}`);
console.log(problems.length === 0 ? "CSS tokens OK" : `${problems.length} raw value(s) found`);
process.exitCode = problems.length === 0 ? 0 : 1;
