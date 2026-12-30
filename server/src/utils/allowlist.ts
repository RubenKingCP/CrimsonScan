import { AllowedHost } from "../model/AllowedHost.js";


/**
 * Returns the hostname of a URL.
 *
 * @param target - An absolute http(s) URL, already validated by zod.
 * @returns The hostname, without protocol, path or query.
 *
 * @example
 * normalizeHost("https://shop.com/cart?id=5"); // "shop.com"
 */
export function normalizeHost(target: string): string {
    const hostname: string = new URL(target).hostname;
    
    if(hostname.endsWith('.')) {
        return hostname.slice(0, -1);
    }
    return hostname;   
}

/**
 * Checks whether the URL's host is on the allowlist (exact match only).
 *
 * @param target - An absolute http(s) URL, already validated by zod.
 * @param allowed - Allowed bare hostnames, lowercase.
 * @returns True if the normalized hostname is in the set.
 *
 * @example
 * isHostAllowed("https://SHOP.com./cart", new Set(["shop.com"])); // true
 */
export function isHostAllowed(target: string, allowed: ReadonlySet<string>): boolean {
    return allowed.has(normalizeHost(target));
}

/**
 * Checks a scan target against both allowlists: SCAN_ALLOWLIST (fixed, from .env)
 * and the hosts admins added in the database. Deny by default.
 *
 * @param target - An absolute http(s) URL, already validated by zod.
 * @param envHosts - The hosts from SCAN_ALLOWLIST.
 * @returns True if the exact hostname is on either list.
 *
 * @example
 * await isTargetAllowed("https://shop.com/cart", env.scanAllowlist);
 */
export async function isTargetAllowed(target: string, envHosts: ReadonlySet<string>): Promise<boolean> {
    if (isHostAllowed(target, envHosts)) return true;
    return (await AllowedHost.exists({ hostname: normalizeHost(target) })) !== null;
}
