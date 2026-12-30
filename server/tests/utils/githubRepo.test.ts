import { describe, it, expect } from "vitest";
import { parseGithubRepo, toRepoUrl } from "../../src/utils/githubRepo.js";

// Test: src/utils/githubRepo.ts

describe("parseGithubRepo", () => {
    it("accepts a plain repo URL", () => {
        expect(parseGithubRepo("https://github.com/OWASP/NodeGoat")).toEqual({ owner: "OWASP", repo: "NodeGoat" });
    });

    it("accepts .git, a trailing slash and spaces around it", () => {
        expect(parseGithubRepo("  https://github.com/OWASP/NodeGoat.git ")).toEqual({ owner: "OWASP", repo: "NodeGoat" });
        expect(parseGithubRepo("https://github.com/OWASP/NodeGoat/")).toEqual({ owner: "OWASP", repo: "NodeGoat" });
    });

    it("accepts dots, dashes and underscores in the repo name", () => {
        expect(parseGithubRepo("https://github.com/a-b/my_repo.js")).toEqual({ owner: "a-b", repo: "my_repo.js" });
    });

    it.each([
        ["http, not https", "http://github.com/OWASP/NodeGoat"],
        ["another host", "https://gitlab.com/OWASP/NodeGoat"],
        ["a look-alike host", "https://github.com.evil.example/OWASP/NodeGoat"],
        ["www subdomain", "https://www.github.com/OWASP/NodeGoat"],
        ["a port", "https://github.com:8443/OWASP/NodeGoat"],
        ["a login", "https://user:pass@github.com/OWASP/NodeGoat"],
        ["a query", "https://github.com/OWASP/NodeGoat?tab=readme"],
        ["a hash", "https://github.com/OWASP/NodeGoat#readme"],
        ["a branch path", "https://github.com/OWASP/NodeGoat/tree/master"],
        ["only an owner", "https://github.com/OWASP"],
        ["dot-dot as the repo", "https://github.com/OWASP/.."],
        ["dot-dot that leaves the owner", "https://github.com/OWASP/../evil/repo"],
        ["owner starting with a dash", "https://github.com/-bad/repo"],
        ["owner with a double dash", "https://github.com/a--b/repo"],
        ["owner too long", `https://github.com/${"a".repeat(40)}/repo`],
        ["encoded slash in the repo", "https://github.com/OWASP/a%2Fb"],
        ["not a URL", "OWASP/NodeGoat"],
        ["empty", ""],
    ])("rejects %s", (_name: string, input: string) => {
        expect(parseGithubRepo(input)).toBeNull();
    });
});

describe("toRepoUrl", () => {
    it("builds one canonical spelling", () => {
        const ref = parseGithubRepo("https://github.com/OWASP/NodeGoat.git/");
        expect(ref).not.toBeNull();
        if (ref !== null) expect(toRepoUrl(ref)).toBe("https://github.com/OWASP/NodeGoat");
    });
});
