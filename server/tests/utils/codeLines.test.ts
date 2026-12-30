import { describe, expect, it } from "vitest";
import { sliceLines } from "../../src/utils/codeLines.js";

// Test: src/utils/codeLines.ts (only these lines of a private file leave the server)

describe("sliceLines", () => {
    const file = Array.from({ length: 100 }, (_v: unknown, i: number): string => `line ${i + 1}`).join("\n");

    it("returns the hit lines with 2 lines of context", () => {
        const lines = sliceLines(file, 10, 11);
        expect(lines.map((l) => l.number)).toEqual([8, 9, 10, 11, 12, 13]);
        expect(lines.filter((l) => l.hit).map((l) => l.number)).toEqual([10, 11]);
    });
    it("never sends more than 30 hit lines, even for a huge range", () => {
        const lines = sliceLines(file, 1, 100);
        expect(lines.filter((l) => l.hit)).toHaveLength(30);
        expect(lines.length).toBeLessThanOrEqual(32);
    });
    it("stays inside the file at the edges", () => {
        expect(sliceLines("a\nb", 1, 1).map((l) => l.number)).toEqual([1, 2]);
    });
});
