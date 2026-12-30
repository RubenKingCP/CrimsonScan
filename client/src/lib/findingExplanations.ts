// client/src/lib/findingExplanations.ts
// Static, plain-language text per finding category (set by the server from Nuclei tags).
// The finding page shows this instead of only repeating the scanner's title.
// Logic-free on purpose: the page decides what to render, this file is just data.
import type { FindingCategory } from "@/types/findings";

/** What the finding page shows for one category. */
export interface FindingExplanation {
  /** Short name, shown as a label, e.g. "SQL injection". */
  readonly label: string;
  /** What the problem is, in one or two sentences. */
  readonly whatsWrong: string;
  /** What an attacker could do with it. */
  readonly impact: string;
  /** Ordered fix steps. */
  readonly fixSteps: readonly string[];
  /** Slug of the matching /learn page (see lib/owasp.ts). */
  readonly learnSlug: string;
}

/**
 * One explanation per category. `satisfies` makes TypeScript complain
 * if a category is added to FindingCategory but forgotten here.
 */
export const FINDING_EXPLANATIONS = {
  sqli: {
    label: "SQL injection",
    whatsWrong:
      "A value from the request reaches a database query as part of the SQL text. The scanner sent characters like a quote and the page answered with a database error or changed behaviour, so the input is not kept apart from the query.",
    impact:
      "An attacker can read or change data they should not see, skip a login check, or in some setups run commands on the database server.",
    fixSteps: [
      "Use parameterized queries or prepared statements: pass user input as a parameter, never by joining strings into the SQL.",
      "If you use an ORM, avoid its raw query helpers with string templates; use its query builder instead.",
      "Validate input against what you expect (a number, an id format, a short list of allowed values).",
      "Hide database error messages from users and log them on the server instead.",
      "Give the app's database user only the rights it needs.",
    ],
    learnSlug: "a05-injection",
  },
  xss: {
    label: "Cross-site scripting (XSS)",
    whatsWrong:
      "Text from the request is put into the page without being escaped. The scanner's test markup came back in the HTML as live code, so a browser would run it.",
    impact:
      "Someone who sends a crafted link to a user can run JavaScript in that user's session: read what they see, act as them, or show a fake login form.",
    fixSteps: [
      "Escape output for where it goes (HTML text, attribute, URL, JavaScript). Template engines and React do this by default, so don't bypass it with raw HTML features.",
      "Never insert user input with innerHTML, dangerouslySetInnerHTML or document.write; if you must render HTML, clean it with a sanitizer such as DOMPurify.",
      "Add a Content-Security-Policy without 'unsafe-inline' scripts, so injected code is blocked even if one spot is missed.",
      "Set session cookies as HttpOnly, so scripts cannot read them.",
    ],
    learnSlug: "a05-injection",
  },
  lfi: {
    label: "Path traversal / local file inclusion",
    whatsWrong:
      "A request parameter is used to build a file path on the server. The scanner asked for a known system file with sequences like ../ and the content came back in the response.",
    impact:
      "An attacker can read files the app can reach: configuration, source code, keys or passwords. In some setups this leads to running code on the server.",
    fixSteps: [
      "Don't build file paths from user input. Map an id or name to a fixed list of allowed files instead.",
      "If a path is unavoidable, resolve it and check that it is still inside the intended folder (for example path.resolve, then compare the prefix).",
      "Reject input that contains .., slashes or encoded versions of them.",
      "Run the app as a user that cannot read sensitive files, ideally in a container with a read-only file system.",
    ],
    learnSlug: "a01-broken-access-control",
  },
  "open-redirect": {
    label: "Open redirect",
    whatsWrong:
      "The site redirects to an address taken from the request (for example ?next= or ?url=) without checking it. The scanner made it redirect to an outside domain.",
    impact:
      "Attackers can send links that start on your trusted domain but land on their phishing page, and can sometimes steal login tokens that travel with the redirect.",
    fixSteps: [
      "Only allow relative paths that start with a single / (not // or /\\), or check the target against a list of allowed hosts.",
      "Better: redirect by key (?next=dashboard) and map keys to fixed URLs on the server.",
      "If an outside redirect is really needed, show an interstitial page that names the destination.",
    ],
    learnSlug: "a01-broken-access-control",
  },
  crlf: {
    label: "CRLF injection (header injection)",
    whatsWrong:
      "A value from the request is written into an HTTP response header without removing line breaks. The scanner added encoded \\r\\n characters and a header of its own appeared in the response.",
    impact:
      "An attacker can add headers to your response, such as Set-Cookie to plant a cookie, or split the response to inject content and poison caches.",
    fixSteps: [
      "Never copy raw input into response headers; if you must, remove or reject \\r and \\n (and their encoded forms %0d, %0a).",
      "Use your framework's header and redirect helpers, which reject line breaks in current versions, and keep the framework up to date.",
      "For redirects, validate the target URL as for open redirects.",
    ],
    learnSlug: "a05-injection",
  },
} as const satisfies Readonly<Record<FindingCategory, FindingExplanation>>;

/**
 * Returns the explanation for a finding's category.
 *
 * @param category - The finding's category; older findings have none.
 * @returns The explanation, or undefined so the page falls back to the scanner text.
 * @example
 * getFindingExplanation("sqli")?.label; // "SQL injection"
 * getFindingExplanation(undefined);     // undefined
 */
export function getFindingExplanation(category: FindingCategory | undefined): FindingExplanation | undefined {
  return category === undefined ? undefined : FINDING_EXPLANATIONS[category];
}
