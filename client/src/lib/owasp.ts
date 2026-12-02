// client/src/lib/owasp.ts
// TO READ: static data for the OWASP guide (/learn and /learn/[slug]).
//  - OWASP Top 10:2025 (same numbering as the proposal: A02 = Security Misconfiguration, A05 = Injection).
//  - No fetch, no server: the pages import this array directly.
//  - Later you can reuse it for slugForRule(): map a finding's ruleId -> a slug here.

/** The ten category codes, as a union so a typo is a compile error. */
export type OwaspCode = "A01" | "A02" | "A03" | "A04" | "A05" | "A06" | "A07" | "A08" | "A09" | "A10";

/** How much of a category an outside URL scan (CrimsonScan) can see. */
export type Coverage = "good" | "partial" | "none";

/** One "vulnerable vs fixed" code pair. */
export interface CodeExample {
  readonly title: string;
  readonly bad: string;
  readonly good: string;
  readonly note: string;
}

/** One OWASP Top 10 category with everything the guide pages show. */
export interface OwaspCategory {
  readonly code: OwaspCode;
  readonly slug: string;
  readonly name: string;
  /** One line, shown in the list. */
  readonly summary: string;
  /** A short paragraph, shown on the detail page. */
  readonly description: string;
  readonly impact: readonly string[];
  readonly examples: readonly CodeExample[];
  readonly prevention: readonly string[];
  readonly coverage: Coverage;
  /** What CrimsonScan can (or cannot) check for this category. */
  readonly detects: string;
}

/** Official project page; each detail page links to it. */
export const OWASP_TOP10_URL = "https://owasp.org/www-project-top-ten/" as const;

/** The OWASP Top 10:2025 categories, in order. */
export const OWASP_TOP_10: readonly OwaspCategory[] = [
  {
    code: "A01",
    slug: "a01-broken-access-control",
    name: "Broken Access Control",
    summary: "Users can see or change data that is not theirs.",
    description:
      "Access control decides who may do what. It is broken when the server trusts the client to ask only for its own data. Changing an id in the URL, calling an admin route directly, or skipping a check on one route is often enough.",
    impact: [
      "Reading other users' data (for example, changing /orders/41 to /orders/42).",
      "Editing or deleting records that belong to someone else.",
      "Normal users reaching admin features.",
    ],
    examples: [
      {
        title: "Fetching a record by id only",
        bad: `app.get("/scans/:id", async (req, res) => {
  // Any logged-in user can read ANY scan by guessing its id.
  const scan = await Scan.findById(req.params.id);
  res.json({ scan });
});`,
        good: `app.get("/scans/:id", requireAuth, async (req, res) => {
  // The owner is part of the query, so other users' scans don't match.
  const scan = await Scan.findOne({
    _id: req.params.id,
    userId: req.session.userId,
  });
  if (!scan) return res.status(404).json({ error: "Scan not found" });
  res.json({ scan });
});`,
        note: "Return the same 404 for \"does not exist\" and \"not yours\", so attackers can't learn which ids exist.",
      },
    ],
    prevention: [
      "Deny by default: every route needs an explicit check.",
      "Put the owner (userId) inside the database query, not in an if after it.",
      "Check roles on the server. Hiding a button in the UI is not a check.",
      "Write a test that logs in as user B and tries to read user A's data.",
    ],
    coverage: "partial",
    detects:
      "The light scan finds open redirects and exposed admin or backup paths. Most access-control bugs need two logged-in users to test, which an outside URL scan cannot do.",
  },
  {
    code: "A02",
    slug: "a02-security-misconfiguration",
    name: "Security Misconfiguration",
    summary: "Unsafe defaults, missing headers, or files that should not be public.",
    description:
      "The code can be correct and the app still unsafe because of how it is set up: debug mode left on, default passwords, directory listing, missing security headers, or a CORS rule that lets any site read responses.",
    impact: [
      "Config files, .git folders or backups downloadable by anyone.",
      "Missing headers make XSS and clickjacking easier.",
      "Too-open CORS lets another site read a logged-in user's data.",
    ],
    examples: [
      {
        title: "CORS and security headers",
        bad: `// Reflects ANY origin and sends cookies: every site can read your API.
app.use(cors({ origin: true, credentials: true }));
// No helmet: no CSP, no X-Frame-Options, X-Powered-By leaks "Express".`,
        good: `import helmet from "helmet";

app.use(helmet());
// Only your own frontend may read responses with cookies.
app.use(cors({ origin: env.CLIENT_URL, credentials: true }));`,
        note: "Keep one exact origin (no trailing slash) per environment, loaded from env.",
      },
    ],
    prevention: [
      "Same hardened setup in every environment, with secrets in env variables.",
      "Turn off debug output and directory listing in production.",
      "Set security headers (helmet does most of them).",
      "Remove sample apps, default accounts and unused features.",
    ],
    coverage: "good",
    detects:
      "Good fit for a URL scan. The light scan (Nuclei misconfig and exposure templates) finds exposed files and panels, missing headers and weak TLS. The heavy scan (ZAP) adds cookie flags and CSP checks.",
  },
  {
    code: "A03",
    slug: "a03-software-supply-chain-failures",
    name: "Software Supply Chain Failures",
    summary: "A library, package or build step you depend on is vulnerable or compromised.",
    description:
      "Modern apps are mostly other people's code. If a dependency has a known bug, is abandoned, or is replaced by a malicious version, your app inherits the problem. The build pipeline (CI, install scripts) is part of the chain too.",
    impact: [
      "A known CVE in an old library becomes a CVE in your app.",
      "A hijacked package runs code on your server or users' browsers.",
      "Unpinned versions change silently between builds.",
    ],
    examples: [
      {
        title: "Unpinned dependencies",
        bad: `// package.json
"dependencies": {
  "express": "*",
  "left-pad": "latest"
}
// and in CI:
npm install`,
        good: `// package.json
"dependencies": {
  "express": "^5.1.0"
}
// commit package-lock.json, and in CI:
npm ci
npm audit --omit=dev`,
        note: "npm ci installs exactly what the lockfile says and fails if it doesn't match package.json.",
      },
    ],
    prevention: [
      "Commit the lockfile and install with npm ci.",
      "Run npm audit (or Dependabot) and update regularly.",
      "Remove dependencies you don't use.",
      "Install from trusted registries only, and review install scripts.",
    ],
    coverage: "partial",
    detects:
      "A URL scan can't see your package.json. The heavy scan (ZAP) can still flag known-vulnerable JavaScript libraries that the page loads in the browser.",
  },
  {
    code: "A04",
    slug: "a04-cryptographic-failures",
    name: "Cryptographic Failures",
    summary: "Sensitive data is not encrypted, or is protected with weak crypto.",
    description:
      "Passwords, tokens and personal data need the right protection: TLS on the wire, slow salted hashes for passwords, and strong random values for tokens. Old algorithms (MD5, SHA-1) or home-made crypto give a false sense of safety.",
    impact: [
      "Leaked password hashes are cracked in minutes.",
      "Data sent over plain HTTP is read on public Wi-Fi.",
      "Predictable reset tokens let attackers take over accounts.",
    ],
    examples: [
      {
        title: "Storing passwords",
        bad: `import { createHash } from "node:crypto";

// Fast hash, no salt: same password -> same hash, cracked by lookup tables.
const hash = createHash("md5").update(password).digest("hex");`,
        good: `import bcrypt from "bcrypt";

// Slow, salted, with a cost factor you can raise later.
const hash: string = await bcrypt.hash(password, 12);
const ok: boolean = await bcrypt.compare(attempt, hash);`,
        note: "For tokens (email verify, password reset) use crypto.randomBytes(32), and store only its SHA-256 hash.",
      },
    ],
    prevention: [
      "HTTPS everywhere, with HSTS. Cookies marked Secure.",
      "Passwords: bcrypt, scrypt or argon2. Never MD5 or SHA-1.",
      "Tokens from crypto.randomBytes, never Math.random.",
      "Don't store sensitive data you don't need.",
    ],
    coverage: "partial",
    detects:
      "The light scan checks TLS (old protocols, weak ciphers, expired certificates). The heavy scan flags cookies without Secure. How passwords are stored is invisible from outside.",
  },
  {
    code: "A05",
    slug: "a05-injection",
    name: "Injection",
    summary: "User input is run as code: SQL, NoSQL, shell commands or HTML (XSS).",
    description:
      "Injection happens when input is glued into something that gets interpreted, like a SQL query, a shell command, or HTML. The attacker's text stops being data and becomes instructions.",
    impact: [
      "SQL injection: read or delete the whole database.",
      "XSS: run JavaScript in other users' browsers and act as them.",
      "Command injection: run commands on the server.",
    ],
    examples: [
      {
        title: "SQL injection",
        bad: `// email = "' OR '1'='1" returns every user.
const rows = await db.query(
  "SELECT * FROM users WHERE email = '" + email + "'"
);`,
        good: `// Parameterised: the driver sends email as data, never as SQL.
const rows = await db.query(
  "SELECT * FROM users WHERE email = $1",
  [email]
);`,
        note: "MongoDB has the same problem: validate types with zod so { \"$ne\": null } can't reach a query.",
      },
      {
        title: "Cross-site scripting (XSS)",
        bad: `// comment = "<img src=x onerror=alert(document.cookie)>"
<div dangerouslySetInnerHTML={{ __html: comment }} />`,
        good: `// React escapes text by default.
<div>{comment}</div>`,
        note: "If you really need HTML, sanitise it first (for example with DOMPurify).",
      },
    ],
    prevention: [
      "Parameterised queries or an ORM. Never build queries with string +.",
      "Validate input with a schema (zod) on the server.",
      "Let the framework escape output. Avoid dangerouslySetInnerHTML.",
      "Add a Content-Security-Policy as a second layer.",
    ],
    coverage: "good",
    detects:
      "Core feature. The light scan runs Nuclei sqli, xss and lfi templates. The heavy scan (ZAP active scan) tries injection payloads on every form and parameter it finds.",
  },
  {
    code: "A06",
    slug: "a06-insecure-design",
    name: "Insecure Design",
    summary: "The feature itself is unsafe, even if the code has no bugs.",
    description:
      "Some problems are in the plan, not the code: a password reset with no rate limit, a coupon that can be applied twice, a security question anyone can look up. Fixing a typo won't help. The flow has to change.",
    impact: [
      "Brute force on login or reset codes.",
      "Business-logic abuse (free items, negative quantities).",
      "Missing limits that make denial of service easy.",
    ],
    examples: [
      {
        title: "Login without a limit",
        bad: `// Unlimited tries: a 6-digit code falls in minutes.
router.post("/login", loginHandler);`,
        good: `import rateLimit from "express-rate-limit";

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 10,                // per IP
});

router.post("/login", loginLimiter, loginHandler);`,
        note: "Ask \"what if someone does this 10,000 times?\" for every feature while you design it.",
      },
    ],
    prevention: [
      "Threat-model each feature: who could abuse it, and how?",
      "Rate-limit anything that checks a secret.",
      "Validate business rules on the server (prices, quantities, states).",
      "Reuse proven patterns instead of inventing your own.",
    ],
    coverage: "none",
    detects:
      "Not detectable automatically. Design flaws need a human to review the flow. CrimsonScan's own rate limits and one-active-scan rule are examples of design-level fixes.",
  },
  {
    code: "A07",
    slug: "a07-authentication-failures",
    name: "Authentication Failures",
    summary: "Login, sessions or password reset can be bypassed or hijacked.",
    description:
      "Authentication proves who a user is. It fails when passwords are weak, sessions live forever, session ids are reused after login, or reset links never expire.",
    impact: [
      "Credential stuffing with passwords leaked from other sites.",
      "Session fixation: the attacker sets the session id before the victim logs in.",
      "Stolen cookies that work for months.",
    ],
    examples: [
      {
        title: "Session fixation",
        bad: `// Keeps the SAME session id from before login.
req.session.userId = user.id;
res.json({ user });`,
        good: `// New id after login: an id planted earlier becomes useless.
req.session.regenerate((err) => {
  if (err) return next(err);
  req.session.userId = user.id;
  res.json({ user });
});`,
        note: "Also set the cookie as httpOnly, Secure and SameSite, and give it a maxAge.",
      },
    ],
    prevention: [
      "Regenerate the session on login. Destroy it on logout.",
      "Minimum password length, and check against leaked-password lists.",
      "Same error for \"wrong email\" and \"wrong password\".",
      "Short-lived, single-use reset tokens. Offer MFA where you can.",
    ],
    coverage: "partial",
    detects:
      "The heavy scan checks session cookie flags (HttpOnly, Secure, SameSite) and login forms sent over HTTP. Logic bugs such as fixation need a logged-in test.",
  },
  {
    code: "A08",
    slug: "a08-software-or-data-integrity-failures",
    name: "Software or Data Integrity Failures",
    summary: "Code or data is trusted without checking it wasn't changed.",
    description:
      "The app accepts code or data from somewhere and assumes it is the original: a script from a CDN, an auto-update, a serialized object in a cookie. If anyone in the middle can change it, they control your app.",
    impact: [
      "A compromised CDN injects code into every page.",
      "Tampered cookies or hidden fields change prices or roles.",
      "Unsafe deserialization runs attacker code.",
    ],
    examples: [
      {
        title: "Third-party script without integrity",
        bad: `<script src="https://cdn.example.com/chart.min.js"></script>`,
        good: `<script
  src="https://cdn.example.com/chart.min.js"
  integrity="sha384-..."
  crossorigin="anonymous"
></script>`,
        note: "With integrity (SRI) the browser refuses the file if a single byte changed.",
      },
    ],
    prevention: [
      "Use Subresource Integrity for CDN files, or host them yourself.",
      "Never trust client-side data (cookies, hidden inputs) for prices or roles.",
      "Sign data you must hand to the client, and verify it when it comes back.",
      "Protect the CI pipeline: reviewed changes, limited secrets.",
    ],
    coverage: "partial",
    detects:
      "The heavy scan (ZAP) flags scripts loaded without an integrity attribute. Server-side deserialization and CI security can't be seen from a URL.",
  },
  {
    code: "A09",
    slug: "a09-security-logging-and-alerting-failures",
    name: "Security Logging and Alerting Failures",
    summary: "Attacks happen and nobody notices, or the logs leak secrets.",
    description:
      "Logging is how you find out you were attacked. It fails when important events (failed logins, access denied) aren't recorded, nobody is alerted, or the logs themselves contain passwords and tokens.",
    impact: [
      "Breaches go unnoticed for months.",
      "No trail to understand what happened afterwards.",
      "Passwords in logs leak to anyone who can read them.",
    ],
    examples: [
      {
        title: "What to log",
        bad: `// Logs the password, and says nothing on failure.
console.log("login", req.body);
if (!ok) return res.status(401).json({ error: "Invalid login" });`,
        good: `if (!ok) {
  logger.warn({ event: "login_failed", email, ip: req.ip });
  return res.status(401).json({ error: "Invalid login" });
}
logger.info({ event: "login_ok", userId: user.id });`,
        note: "Log who, what, when and from where. Never passwords, tokens or full cookies.",
      },
    ],
    prevention: [
      "Log logins, failures, access-denied and admin actions.",
      "Use structured logs (JSON) so they can be searched.",
      "Alert on spikes, for example 100 failed logins in a minute.",
      "Redact secrets before writing a log line.",
    ],
    coverage: "none",
    detects:
      "Not visible from outside. A scanner can't know whether your server logged its requests. This is a code and operations review item.",
  },
  {
    code: "A10",
    slug: "a10-mishandling-of-exceptional-conditions",
    name: "Mishandling of Exceptional Conditions",
    summary: "Errors are handled in a way that leaks details or fails open.",
    description:
      "Every app hits errors: timeouts, bad input, a database that is down. The risk is in what happens next: a stack trace sent to the user, a crash that takes the server down, or a check that says \"allowed\" because it threw.",
    impact: [
      "Stack traces reveal file paths, versions and queries.",
      "\"Fail open\" turns an outage into a security hole.",
      "Unhandled rejections crash the whole server.",
    ],
    examples: [
      {
        title: "Fail open vs fail closed",
        bad: `let allowed = false;
try {
  allowed = await checkPermission(user, scan);
} catch {
  allowed = true; // service down -> everyone allowed
}`,
        good: `let allowed = false;
try {
  allowed = await checkPermission(user, scan);
} catch (err: unknown) {
  logger.error({ event: "permission_check_failed", err });
  allowed = false; // when in doubt, deny
}`,
        note: "If the check can't finish, the answer is \"no\".",
      },
      {
        title: "Error responses",
        bad: `app.use((err, req, res, next) => {
  res.status(500).json({ error: err.stack });
});`,
        good: `app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  logger.error({ err });                 // details stay on the server
  res.status(500).json({ error: "Something went wrong" });
});`,
        note: "The user gets a generic message. The details go to the logs.",
      },
    ],
    prevention: [
      "One central error handler with generic messages to the client.",
      "Fail closed: on error, deny.",
      "Catch async errors, and handle unhandledRejection.",
      "Set timeouts and limits on everything external.",
    ],
    coverage: "partial",
    detects:
      "The heavy scan (ZAP) flags error pages that leak stack traces or framework details. Fail-open logic can only be found by reading the code.",
  },
];

/**
 * Finds a category by its URL slug.
 * @param slug - The [slug] segment, e.g. "a05-injection".
 * @returns The category, or undefined if no category has that slug.
 */
export function getCategoryBySlug(slug: string): OwaspCategory | undefined {
  return OWASP_TOP_10.find((category) => category.slug === slug);
}

/** Label shown on the coverage badge. */
export const COVERAGE_LABEL: Readonly<Record<Coverage, string>> = {
  good: "Detected by CrimsonScan",
  partial: "Partly detected",
  none: "Needs a code review",
};
