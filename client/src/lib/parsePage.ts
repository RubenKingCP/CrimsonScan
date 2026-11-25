/**
 * Parses the `page` search param into a page number (1-based).
 *
 * Why so defensive? The URL is user input. `?page=abc`, `?page=-3`,
 * `?page=2.5`, `?page=1&page=2` (array!) or no param at all must all
 * fall back to something valid instead of crashing the page or sending
 * a bad `skip` to the API.
 *
 * @param raw - value from `searchParams.page` (string, string[] or undefined)
 * @returns an integer >= 1 (defaults to 1)
 */
export function parsePage(raw: string | string[] | undefined): number {
  // ?page=1&page=2 gives an array: take the first value only.
  const value: string | undefined = Array.isArray(raw) ? raw[0] : raw;
  if (value === undefined) return 1;
 
  const n: number = Number(value); // "" -> 0, "abc" -> NaN, "2.5" -> 2.5
  return Number.isInteger(n) && n >= 1 ? n : 1;
}
 