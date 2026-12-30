import { describe, expect, it } from "vitest";
import { categorize, readTags } from "../../src/scanner/findingCategory.js";

describe("readTags", () => {
  it("accepts a list and a comma string", () => {
    expect(readTags(["SQLi", " dast "])).toEqual(["sqli", "dast"]);
    expect(readTags("crlf, dast,,vuln")).toEqual(["crlf", "dast", "vuln"]);
  });

  it("returns [] for any other shape", () => {
    expect(readTags(undefined)).toEqual([]);
    expect(readTags({ tags: "xss" })).toEqual([]);
    expect(readTags([1, null, "xss"])).toEqual(["xss"]);
  });
});

describe("categorize", () => {
  // Real template ids + tags from nuclei-templates dast/ (30 Dec 2026).
  it.each([
    ["sqli-error-based", ["sqli", "error", "dast", "vuln"], "sqli"],
    ["time-based-sqli", ["time-based-sqli", "sqli", "dast", "blind", "vuln"], "sqli"],
    ["reflected-xss", ["xss", "rxss", "dast", "vuln"], "xss"],
    ["lfi-keyed", ["dast", "pathtraversal", "lfi", "vuln"], "lfi"],
    ["open-redirect-bypass", ["redirect", "dast", "vuln"], "open-redirect"],
    ["crlf-injection", ["crlf", "dast", "vuln"], "crlf"],
  ] as const)("%s -> %s", (id: string, tags: readonly string[], expected: string): void => {
    expect(categorize(id, tags)).toBe(expected);
  });

  it("falls back to template-id words when there are no tags", () => {
    expect(categorize("error-based-sql-injection", [])).toBe("sqli");
    expect(categorize("generic-linux-lfi", [])).toBe("lfi");
    expect(categorize("open-redirect-generic", [])).toBe("open-redirect");
  });

  it("uses priority order when tags point to several categories", () => {
    expect(categorize("x", ["crlf", "xss", "sqli"])).toBe("sqli");
  });

  it("returns undefined for checks without a category", () => {
    expect(categorize("http-missing-security-headers", ["misconfig", "headers"])).toBeUndefined();
    expect(categorize("cookie-injection", ["reflected", "dast", "cookie", "injection"])).toBeUndefined();
  });

  it("ignores Object.prototype names", () => {
    expect(categorize("constructor", ["constructor", "__proto__", "toString"])).toBeUndefined();
  });
});
