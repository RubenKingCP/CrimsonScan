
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