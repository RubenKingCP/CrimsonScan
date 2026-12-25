/** Give up on a site that has not answered after this. */
const TIMEOUT_MS = 5_000;

/**
 * Checks that a website answers on this host, over https or else http.
 * Any answer counts, even an error page: it proves a web server is there.
 * Redirects are not followed, because they could lead to a private address.
 *
 * @param host - A bare hostname that already passed isSafeUrl.
 * @returns True if the site answered.
 *
 * @example
 * await isReachable("shop.com"); // true
 */
export async function isReachable(host: string): Promise<boolean> {
  for (const protocol of ["https", "http"] as const) {
    try {
      const res = await fetch(`${protocol}://${host}/`, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      await res.body?.cancel(); // only the answer matters, not the page
      return true;
    } catch {
      // No answer: try the next protocol
    }
  }
  return false;
}
