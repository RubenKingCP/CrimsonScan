// server/src/config/env.ts
const errors: string[] = []; // collect every problem, throw once at the end

/** Parses SERVER_PORT; defaults when unset, records an error if invalid. */
function getPort(value: string | undefined, defaultPort: number = 4000): number {
    if (value === undefined || value.trim() === "") return defaultPort;

    const port: number = Number(value);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        errors.push(`SERVER_PORT must be an integer between 1 and 65535, got "${value}"`);
        return defaultPort;
    }
    return port;
}

/** Reads a required env var; records an error if it's missing or blank. */
function requireVar(name: string): string {
    const value: string | undefined = process.env[name]?.trim();
    if (value === undefined || value === "") {
        errors.push(`${name} must not be empty in server/.env`);
        return "";
    }
    return value;
}

/** Reads a required absolute URL without a trailing slash (CORS compares exactly). */
function requireUrl(name: string): string {
    const value: string = requireVar(name);
    if (value === "") return value;
    try {
        new URL(value);
    } catch {
        errors.push(`${name} is not a valid URL: "${value}"`);
    }
    return value.replace(/\/+$/, ""); // strip trailing slashes
}

const NODE_ENVS = ["development", "production", "test"] as const;
type NodeEnv = (typeof NODE_ENVS)[number];

/** True if the string is one of the known NODE_ENV values. */
function isNodeEnv(x: string): x is NodeEnv {
    return (NODE_ENVS as readonly string[]).includes(x);
}

/** Reads NODE_ENV; defaults to "development" when unset. */
function getNodeEnv(): NodeEnv {
    const value: string = process.env.NODE_ENV?.trim() || "development";
    if (!isNodeEnv(value)) errors.push(`NODE_ENV must be one of ${NODE_ENVS.join(", ")}`);
    return isNodeEnv(value) ? value : "development";
}

/**
 * Reads COOKIE_DOMAIN (e.g. ".rubenking.me") so the session cookie is shared
 * between api.* and app.*. Optional in dev (localhost = host-only cookie),
 * required in production. Must be a bare domain: no scheme, port or path.
 */
function getCookieDomain(nodeEnv: NodeEnv): string | undefined {
    const value: string | undefined = process.env.COOKIE_DOMAIN?.trim();
    if (value === undefined || value === "") {
        if (nodeEnv === "production") {
            errors.push("COOKIE_DOMAIN must be set in production (e.g. .rubenking.me)");
        }
        return undefined;
    }
    if (!/^\.?[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(value)) {
        errors.push(`COOKIE_DOMAIN must be a bare domain like ".rubenking.me", got "${value}"`);
        return undefined;
    }
    return value;
}

/**
 * Reads a "true" / "false" flag. Anything else is an error, so a typo
 * like "ture" fails at boot instead of silently meaning false.
 */
function getBool(name: string, defaultValue: boolean): boolean {
    const value: string | undefined = process.env[name]?.trim().toLowerCase();
    if (value === undefined || value === "") return defaultValue;
    if (value === "true") return true;
    if (value === "false") return false;
    errors.push(`${name} must be "true" or "false", got "${value}"`);
    return defaultValue;
}

/**
 * Reads a whole number in [min, max]; defaults when unset, records an error if invalid.
 *
 * @param name - Env var name, used in the error message.
 * @param defaultValue - Used when the var is unset or blank.
 * @param min - Smallest allowed value.
 * @param max - Largest allowed value.
 * @returns The parsed number, or the default.
 * @example
 * getIntInRange("SCAN_TIMEOUT_MINUTES", 15, 1, 120); // "20" -> 20, unset -> 15, "abc" -> error
 */
function getIntInRange(name: string, defaultValue: number, min: number, max: number): number {
    const value: string | undefined = process.env[name]?.trim();
    if (value === undefined || value === "") return defaultValue;
    const n: number = Number(value);
    if (!Number.isInteger(n) || n < min || n > max) {
        errors.push(`${name} must be an integer between ${min} and ${max}, got "${value}"`);
        return defaultValue;
    }
    return n;
}

/**
 * Reads CHROMIUM_PATH, needed only when headless crawling is on.
 * Off -> not required (empty string, never used).
 */
function getChromiumPath(headless: boolean): string {
    if (!headless) return process.env.CHROMIUM_PATH?.trim() ?? "";
    return requireVar("CHROMIUM_PATH");
}

// NODE_ENV first: other checks depend on it
const nodeEnv: NodeEnv = getNodeEnv();

// Session secret: required + at least 32 chars
const sessionSecret: string = requireVar("SESSION_SECRET");
if (sessionSecret !== "" && sessionSecret.length < 32) {
    errors.push("SESSION_SECRET must be at least 32 characters");
}

// Server url first, the GitHub callback is built from it
const serverUrl: string = requireUrl("SERVER_URL");

/**
 * Reads SCAN_ALLOWLIST: comma-separated bare hostnames (e.g. "demo.owasp-juice.shop").
 * Empty/unset in production is an error (would block every scan or, worse, tempt a bypass).
 */
function getScanAllowlist(nodeEnv: NodeEnv): ReadonlySet<string> {
    const raw: string = process.env.SCAN_ALLOWLIST?.trim() ?? "";
    const hosts: string[] = raw
        .split(",")
        .map((h: string): string => h.trim().toLowerCase())
        .filter((h: string): boolean => h !== "");

    for (const host of hosts) {
        if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) {
            errors.push(`SCAN_ALLOWLIST entry must be a bare hostname, got "${host}"`);
        }
    }
    if (hosts.length === 0 && nodeEnv === "production") {
        errors.push("SCAN_ALLOWLIST must list at least one hostname in production");
    }
    return new Set(hosts);
}

const scanAllowlist: ReadonlySet<string> = getScanAllowlist(nodeEnv);


// Headless first: CHROMIUM_PATH is required only when it's on
const katanaHeadless: boolean = getBool("KATANA_HEADLESS", false);

// Overall limit for one scan (all tools together). Light ~1 min, standard ~3-5 min.
const scanTimeoutMinutes: number = getIntInRange("SCAN_TIMEOUT_MINUTES", 15, 1, 120);

/** Validated server config. Read once at boot; throws listing every problem. */
export const env = {
    SERVER_PORT: getPort(process.env.SERVER_PORT),
    CLIENT_URL: requireUrl("CLIENT_URL"),
    SERVER_URL: serverUrl,
    MONGODB_URI: requireVar("MONGODB_URI"),
    SESSION_SECRET: sessionSecret,
    COOKIE_NAME: requireVar("COOKIE_NAME"),
    COOKIE_DOMAIN: getCookieDomain(nodeEnv), // string | undefined
    GITHUB_CLIENT_ID: requireVar("GITHUB_CLIENT_ID"),
    GITHUB_CLIENT_SECRET: requireVar("GITHUB_CLIENT_SECRET"),
    GITHUB_REDIRECT_URI: `${serverUrl}/auth/github/callback`,
    GOOGLE_CLIENT_ID: requireVar("GOOGLE_CLIENT_ID"),
    GOOGLE_CLIENT_SECRET: requireVar("GOOGLE_CLIENT_SECRET"),
    GOOGLE_REDIRECT_URI: `${serverUrl}/auth/google/callback`,
    RESEND_API_KEY: requireVar("RESEND_API_KEY"),
    MAIL_FROM: requireVar("MAIL_FROM"),
    NUCLEI_PATH: requireVar("NUCLEI_PATH"),
    KATANA_PATH: requireVar("KATANA_PATH"),
    KATANA_HEADLESS: katanaHeadless,               // kill-switch, default off
    CHROMIUM_PATH: getChromiumPath(katanaHeadless),
    SCAN_TIMEOUT_MS: scanTimeoutMinutes * 60_000,
    NODE_ENV: nodeEnv,
    scanAllowlist,
} as const;

// Fail once with every problem, so the .env is fixed in one go
if (errors.length > 0) {
    throw new Error(`Invalid server/.env:\n- ${errors.join("\n- ")}`);
}
