import { describe, expect, it } from "vitest";
import { toParsedFinding } from "../../src/scanner/nuclei.js";
import type { NucleiResult } from "../../src/types/findings.js";

const TARGET = "https://demo.owasp-juice.shop";

describe("toParsedFinding", () => {
  it("adds the category from the tags", () => {
    const raw: NucleiResult = {
      "template-id": "sqli-error-based",
      info: { name: "Error based SQL Injection", severity: "critical", tags: ["sqli", "error", "dast"] },
      "matched-at": `${TARGET}/rest/products/search?q=test'`,
    };
    const f = toParsedFinding(raw, "critical", TARGET);
    expect(f.category).toBe("sqli");
    expect(f.description).toBe("Error based SQL Injection"); // no description -> name
    expect(f.url).toBe(`${TARGET}/rest/products/search?q=test'`);
  });

  it("leaves category out (not undefined) when none fits", () => {
    const raw: NucleiResult = {
      "template-id": "http-missing-security-headers",
      info: { name: "HTTP Missing Security Headers", severity: "info", tags: "misconfig,headers" },
    };
    const f = toParsedFinding(raw, "low", TARGET);
    expect("category" in f).toBe(false);
    expect(f.url).toBe(TARGET);
  });
});
