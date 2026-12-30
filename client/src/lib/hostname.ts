/**
 * Turns what an admin typed or pasted into the bare hostname the API expects.
 * A full URL ("https://Shop.example.com/path") keeps only its hostname; anything else is
 * trimmed and lowercased and left for the server's zod schema to accept or reject.
 * This is a convenience, not a security check: the server validates again.
 * @param input - Raw text from the hostname field.
 * @returns The hostname to send, e.g. "shop.example.com".
 * @example
 * toHostname("https://Shop.Example.com/login?x=1"); // "shop.example.com"
 * toHostname("  demo.owasp-juice.shop "); // "demo.owasp-juice.shop"
 */
export function toHostname(input: string): string {
  const value: string = input.trim();

  // Only parse when there is a scheme: new URL("shop.com") would throw anyway
  if (/^https?:\/\//i.test(value)) {
    try {
      return new URL(value).hostname.toLowerCase();
    } catch {
      return value.toLowerCase();
    }
  }

  return value.toLowerCase();
}
