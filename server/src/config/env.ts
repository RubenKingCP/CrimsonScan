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


const errors: string[] = []; // collect every problem, throw once at the end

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

// Session secret: required + at least 32 chars
const sessionSecret: string = requireVar("SESSION_SECRET");
if (sessionSecret !== "" && sessionSecret.length < 32) {
    errors.push("SESSION_SECRET must be at least 32 characters");
}

// Server url first, the GitHub callback is built from it
const serverUrl: string = requireUrl("SERVER_URL");

/** Validated server config. Read once at boot; throws listing every problem. */
export const env = {
    SERVER_PORT: getPort(process.env.SERVER_PORT),
    CLIENT_URL: requireUrl("CLIENT_URL"),
    SERVER_URL: serverUrl,
    MONGODB_URI: requireVar("MONGODB_URI"),
    SESSION_SECRET: sessionSecret,
    COOKIE_NAME: requireVar("COOKIE_NAME"),
    GITHUB_CLIENT_ID: requireVar("GITHUB_CLIENT_ID"),
    GITHUB_CLIENT_SECRET: requireVar("GITHUB_CLIENT_SECRET"),
    GITHUB_REDIRECT_URI: `${serverUrl}/auth/github/callback`,
    RESEND_API_KEY: requireVar("RESEND_API_KEY"),
    MAIL_FROM: requireVar("MAIL_FROM"),
    NUCLEI_PATH: requireVar("NUCLEI_PATH"),
    NODE_ENV: getNodeEnv(),
} as const;

// Fail once with every problem, so the .env is fixed in one go
if (errors.length > 0) {
    throw new Error(`Invalid server/.env:\n- ${errors.join("\n- ")}`);
}