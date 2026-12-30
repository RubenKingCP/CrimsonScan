import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { parseSemgrepOutput } from "../../src/scanner/semgrep.js";
import { buildCodeMap } from "../../src/scanner/codeMap.js";
import { toCodeFindings } from "../../src/scanner/semgrepFindings.js";
import { linkFinding, matchRoutes, weaknessFamily, type CodeFindingRef } from "../../src/scanner/linkFindings.js";
import type { CodeRoute } from "../../src/types/codeMap.js";

// Test: src/scanner/linkFindings.ts. Routes from the NodeGoat code-map fixture; code findings
// from BOTH fixtures (opengrep-rules: eval injection, our rule: $where injection).

const commit = { owner: "OWASP", repo: "NodeGoat", sha: "c5cb68a7084e4ae7dcc60e6a98768720a81841e8" } as const;
const read = (name: string): string => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8");
const mapResults = parseSemgrepOutput(read("semgrep-nodegoat-code-map.json"));
const routes: CodeRoute[] = buildCodeMap(mapResults);
const codeFindings: CodeFindingRef[] = [
    ...toCodeFindings(parseSemgrepOutput(read("semgrep-nodegoat.json")), commit),
    ...toCodeFindings(mapResults, commit),
].map((f, i) => ({
    id: `cf${String(i)}`,
    ruleId: f.ruleId,
    title: f.title,
    cweId: f.cweId,
    filePath: f.filePath ?? "",
    lineNumber: f.lineNumber ?? 0,
    endLineNumber: f.endLineNumber ?? 0,
    url: f.url,
}));
const SITE = "https://nodegoat.example";

describe("matchRoutes", () => {
    it("matches a :param segment", () => {
        expect(matchRoutes(`${SITE}/allocations/2?threshold=1`, routes).map((r) => r.pattern)).toEqual(["/allocations/:userId"]);
    });

    it("returns every method for the same path (findings don't say GET or POST)", () => {
        expect(matchRoutes(`${SITE}/contributions`, routes).map((r) => r.method).sort()).toEqual(["get", "post"]);
    });

    it("ignores a trailing slash and the query string", () => {
        expect(matchRoutes(`${SITE}/memos/?x=1`, routes).map((r) => `${r.method} ${r.pattern}`)).toEqual(["get /memos", "post /memos"]);
    });

    it("prefers a static segment over a :param", () => {
        const two: CodeRoute[] = [
            { ...routes[0], method: "get", pattern: "/users/:id" } as CodeRoute,
            { ...routes[0], method: "get", pattern: "/users/me" } as CodeRoute,
        ];
        expect(matchRoutes(`${SITE}/users/me`, two).map((r) => r.pattern)).toEqual(["/users/me"]);
    });

    it("matches nothing for unknown paths, extra segments and bad URLs", () => {
        expect(matchRoutes(`${SITE}/nope`, routes)).toEqual([]);
        expect(matchRoutes(`${SITE}/allocations/2/extra`, routes)).toEqual([]);
        expect(matchRoutes("not a url", routes)).toEqual([]);
    });
});

describe("weaknessFamily", () => {
    it("uses the CWE first, then the rule id", () => {
        expect(weaknessFamily("CWE-89", "anything")).toBe("query-injection");
        expect(weaknessFamily("CWE-943", "cs-nosql-where-injection")).toBe("query-injection");
        expect(weaknessFamily(undefined, "sqli-error-based")).toBe("query-injection");
        expect(weaknessFamily(undefined, "reflected-xss")).toBe("xss");
        expect(weaknessFamily("CWE-95", "code-string-concat")).toBe("code-injection");
    });

    it("returns null for findings that no code line explains", () => {
        expect(weaknessFamily(undefined, "http-missing-security-headers")).toBeNull();
        expect(weaknessFamily("CWE-522", "express-cookie-session-no-secure")).toBeNull();
    });
});

describe("linkFinding on NodeGoat", () => {
    it("links a website SQL injection on /allocations/2 to the $where in allocations-dao.js", () => {
        const links = linkFinding({ url: `${SITE}/allocations/2?threshold=1`, ruleId: "sqli-error-based" }, routes, codeFindings, commit);
        expect(links.map((l) => [l.kind, l.filePath, l.lineNumber])).toEqual([
            ["finding", "ng/app/data/allocations-dao.js", 77],
            ["handler", "ng/app/routes/allocations.js", 11],
        ]);
        expect(links[1]?.url).toBe(`https://github.com/OWASP/NodeGoat/blob/${commit.sha}/ng/app/routes/allocations.js#L11`);
    });

    it("links code injection on /contributions to the 3 eval lines, once each", () => {
        const links = linkFinding({ url: `${SITE}/contributions`, ruleId: "ssti-detect", cweId: "CWE-94" }, routes, codeFindings, commit);
        const evalLines = links.filter((l) => l.kind === "finding").map((l) => [l.ruleId, l.lineNumber]);
        expect(evalLines).toEqual([
            ["code-string-concat", 32],
            ["code-string-concat", 33],
            ["code-string-concat", 34],
            ["eval-detected", 32],
            ["eval-detected", 33],
            ["eval-detected", 34],
        ]);
        expect(links.filter((l) => l.kind === "handler").map((l) => l.lineNumber).sort()).toEqual([12, 28]);
    });

    it("does not link findings of another family (XSS is not the $where injection)", () => {
        const links = linkFinding({ url: `${SITE}/allocations/2`, ruleId: "reflected-xss", cweId: "CWE-79" }, routes, codeFindings, commit);
        expect(links.map((l) => l.kind)).toEqual(["handler"]);
    });

    it("gives only the handler for findings without a family, and nothing for unknown URLs", () => {
        expect(linkFinding({ url: `${SITE}/login`, ruleId: "http-missing-security-headers" }, routes, codeFindings, commit).map((l) => l.kind)).toEqual(["handler", "handler"]);
        expect(linkFinding({ url: `${SITE}/nope`, ruleId: "sqli-error-based" }, routes, codeFindings, commit)).toEqual([]);
    });
});
