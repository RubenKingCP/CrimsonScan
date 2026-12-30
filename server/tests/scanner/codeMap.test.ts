import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { parseSemgrepOutput } from "../../src/scanner/semgrep.js";
import { buildCodeMap, joinRoutePath, resolveImport } from "../../src/scanner/codeMap.js";
import { toCodeFindings } from "../../src/scanner/semgrepFindings.js";
import type { CodeRoute } from "../../src/types/codeMap.js";

// Test: src/scanner/codeMap.ts, with real output of rules/crimsonscan-code-map.yaml on
// OWASP NodeGoat (commit c5cb68a, Semgrep 1.190.0). Only names, paths and lines, no code.

const fixture: string = readFileSync(new URL("../fixtures/semgrep-nodegoat-code-map.json", import.meta.url), "utf8");
const results = parseSemgrepOutput(fixture);
const routes: CodeRoute[] = buildCodeMap(results);

/** The route with this method + pattern, or a test failure. */
function route(method: string, pattern: string): CodeRoute {
    const found = routes.find((r) => r.method === method && r.pattern === pattern);
    if (found === undefined) throw new Error(`no route ${method} ${pattern}`);
    return found;
}

describe("buildCodeMap on NodeGoat", () => {
    it("finds the 19 routes (17 named + 2 inline handlers)", () => {
        expect(routes).toHaveLength(19);
    });

    it("finds the handler in the imported file, not the route file", () => {
        expect(route("get", "/allocations/:userId")).toMatchObject({
            file: "ng/app/routes/index.js",
            line: 63,
            handlerFile: "ng/app/routes/allocations.js",
            handlerLine: 11,
        });
        expect(route("post", "/contributions")).toMatchObject({
            handlerFile: "ng/app/routes/contributions.js",
            handlerLine: 28,
        });
    });

    it("follows the second import level: handler file -> its DAO", () => {
        expect(route("get", "/allocations/:userId").files).toContain("ng/app/data/allocations-dao.js");
    });

    it("applies the app.use('/tutorial', tutorialRouter) prefix", () => {
        expect(route("get", "/tutorial")).toMatchObject({
            file: "ng/app/routes/tutorial.js",
            handlerFile: "ng/app/routes/tutorial.js",
        });
        expect(routes.some((r) => r.file.endsWith("tutorial.js") && r.pattern === "/")).toBe(false);
    });

    it("points inline handlers at the route itself", () => {
        expect(route("get", "/learn")).toMatchObject({ handlerFile: "ng/app/routes/index.js", handlerLine: 70 });
    });

    it("never turns the structure rules into findings, but keeps the $where rule", () => {
        const findings = toCodeFindings(results, { owner: "OWASP", repo: "NodeGoat", sha: "c5cb68a" });
        expect(findings.map((f) => [f.ruleId, f.filePath, f.lineNumber, f.cweId])).toEqual([
            ["cs-nosql-where-injection", "ng/app/data/allocations-dao.js", 77, "CWE-943"],
        ]);
    });
});

describe("resolveImport", () => {
    const files = new Set(["src/a.ts", "src/lib/index.js", "src/b.js"]);

    it("adds the file ending and finds index files", () => {
        expect(resolveImport("src/x.js", "./b", files)).toBe("src/b.js");
        expect(resolveImport("src/x.js", "./lib", files)).toBe("src/lib/index.js");
    });

    it("maps a TypeScript ESM './a.js' import to a.ts", () => {
        expect(resolveImport("src/x.ts", "./a.js", files)).toBe("src/a.ts");
    });

    it("ignores packages, unknown files and paths that leave the repo", () => {
        expect(resolveImport("src/x.js", "express", files)).toBeNull();
        expect(resolveImport("src/x.js", "./missing", files)).toBeNull();
        expect(resolveImport("src/x.js", "../../etc/passwd", files)).toBeNull();
    });
});

describe("joinRoutePath", () => {
    it("joins like Express", () => {
        expect(joinRoutePath("", "/a")).toBe("/a");
        expect(joinRoutePath("/tutorial", "/")).toBe("/tutorial");
        expect(joinRoutePath("/api/", "/users/:id")).toBe("/api/users/:id");
        expect(joinRoutePath("", "/")).toBe("/");
    });
});
