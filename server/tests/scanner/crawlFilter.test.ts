import { describe, expect, it } from "vitest";
import { filterCrawledUrls, MAX_DAST_URLS } from "../../src/scanner/crawlFilter.js";

const TARGET = "https://example.com";

describe("filterCrawledUrls", () => {
  it("keeps every site section when one section fills the cap", () => {
    const angular: readonly string[] = Array.from(
      { length: 60 },
      (_, i: number): string => `${TARGET}/angular/page${i}?q=a`,
    );
    // TODO: 3 URLs από το /reflected/, μετά κλήση του filterCrawledUrls
    const reflected: readonly string[] = Array.from(
        {length: 3},
        (_, i: number) : string => `${TARGET}/reflected/title${i}?q=a`,
    );

    const rawUrls: readonly string[] = [...angular, ...reflected];
    
    // TODO: expect 1: τουλάχιστον ένα /reflected/ στο αποτέλεσμα
    const result: readonly string[] = filterCrawledUrls(TARGET, rawUrls);

    const hasReflected: boolean = result.some((reflecteUrl: string): boolean =>
        reflecteUrl.includes("/reflected/"));
    
    expect(hasReflected).toBe(true);
    expect(result).toHaveLength(MAX_DAST_URLS);
    // TODO: expect 2: μήκος ίσο με MAX_DAST_URLS
    
  });

  it("keeps only the first URL of each shape", () => {
    const rawUrls: readonly string[] = [
      `${TARGET}/item?id=1`,
      `${TARGET}/item?id=2`,
      `${TARGET}/item?id=1&sort=asc`,
      `${TARGET}/item?sort=desc&id=5`,
    ];

    const result: readonly string[] = filterCrawledUrls(TARGET, rawUrls);

    expect(result).toEqual([`${TARGET}/item?id=1`, `${TARGET}/item?id=1&sort=asc`]);
  });
});