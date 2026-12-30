import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { parseSemgrepOutput } from "../../src/scanner/semgrep.js";
import {
    cleanRepoPath,
    firstCwe,
    permalink,
    ruleTitle,
    shortRuleId,
    toCodeFindings,
} from "../../src/scanner/semgrepFindings.js";
import type { ParsedFinding } from "../../src/types/findings.js";

// Test: src/scanner/semgrepFindings.ts, with real Semgrep output on OWASP NodeGoat (23 Dec)

const SHA = "e0f6c4c4a1f2b3c4d5e6f708192a3b4c5d6e7f80";
const commit = { owner: "OWASP", repo: "NodeGoat", sha: SHA } as const;
const fixture: string = readFileSync(new URL("../fixtures/semgrep-nodegoat.json", import.meta.url), "utf8");

describe("toCodeFindings on NodeGoat", () => {
    const findings: ParsedFinding[] = toCodeFindings(parseSemgrepOutput(fixture), commit);

    it("drops the 3 INFO results and keeps the other 14", () => {
        expect(findings).toHaveLength(14);
    });

    it("puts the 3 eval injections (ERROR -> high) first, in line order", () => {
        const high = findings.filter((f) => f.severity === "high");
        expect(high.map((f) => [f.ruleId, f.filePath, f.lineNumber])).toEqual([
            ["code-string-concat", "ng/app/routes/contributions.js", 32],
            ["code-string-concat", "ng/app/routes/contributions.js", 33],
            ["code-string-concat", "ng/app/routes/contributions.js", 34],
        ]);
        expect(findings.slice(0, 3).every((f) => f.severity === "high")).toBe(true);
    });

    it("gives a permalink pinned to the commit, the CWE and the scanner", () => {
        const first = findings[0];
        expect(first).toMatchObject({
            scanner: "semgrep",
            title: "Code string concat",
            cweId: "CWE-95",
            url: `https://github.com/OWASP/NodeGoat/blob/${SHA}/ng/app/routes/contributions.js#L32`,
        });
    });

    it("never stores code: no field holds Semgrep's `lines`", () => {
        expect(JSON.stringify(findings)).not.toContain("requires login");
    });
});

describe("helpers", () => {
    it("cleanRepoPath keeps paths inside the repo only", () => {
        expect(cleanRepoPath("./app/x.js")).toBe("app/x.js");
        expect(cleanRepoPath("app/../x.js")).toBe("x.js");
        expect(cleanRepoPath("../x.js")).toBeNull();
        expect(cleanRepoPath("/etc/passwd")).toBeNull();
        expect(cleanRepoPath("a\\b.js")).toBeNull();
    });

    it("shortRuleId strips the rules folder prefix", () => {
        expect(shortRuleId("opt.rules.javascript.express.security.audit.express-open-redirect")).toBe("express-open-redirect");
    });

    it("ruleTitle makes a readable title", () => {
        expect(ruleTitle("detect-redos")).toBe("Detect redos");
    });

    it("firstCwe reads a list or a string", () => {
        expect(firstCwe(["CWE-601: URL Redirection"])).toBe("CWE-601");
        expect(firstCwe("cwe-79: XSS")).toBe("CWE-79");
        expect(firstCwe(undefined)).toBeUndefined();
        expect(firstCwe(["no id here"])).toBeUndefined();
    });

    it("permalink encodes odd file names and gives a line range", () => {
        expect(permalink(commit, "src/a#b.js", 3, 5)).toBe(
            `https://github.com/OWASP/NodeGoat/blob/${SHA}/src/a%23b.js#L3-L5`,
        );
    });
});

describe("parseSemgrepOutput", () => {
    it("skips a result with missing fields instead of failing", () => {
        const out = JSON.stringify({ results: [{ check_id: "x" }], errors: [] });
        expect(parseSemgrepOutput(out)).toEqual([]);
    });

    it("throws on text that is not JSON", () => {
        expect(() => parseSemgrepOutput("Traceback ...")).toThrow("valid JSON");
    });
});
