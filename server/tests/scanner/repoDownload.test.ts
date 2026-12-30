import { mkdtemp, mkdir, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it, expect } from "vitest";
import { create } from "tar";
import { byteLimit, DEFAULT_LIMITS, extractRepoTarball } from "../../src/scanner/github/repoDownload.js";

// Test: src/scanner/github/repoDownload.ts (no network: the tarball is built here)

let work: string;
let out: string;

beforeEach(async () => {
    work = await mkdtemp(path.join(tmpdir(), "cs-test-src-"));
    out = await mkdtemp(path.join(tmpdir(), "cs-test-out-"));
    // Same layout as a GitHub tarball: one top folder.
    const top: string = path.join(work, "OWASP-NodeGoat-abc1234");
    await mkdir(path.join(top, "app"), { recursive: true });
    await writeFile(path.join(top, "app", "server.js"), "eval(req.body.x);\n");
    await symlink("/etc/passwd", path.join(top, "app", "passwd-link"));
});

afterEach(async () => {
    await rm(work, { recursive: true, force: true });
    await rm(out, { recursive: true, force: true });
});

/** A .tar.gz of the test repo, as a web stream (like fetch's res.body). */
function tarball(): ReadableStream<Uint8Array> {
    return create({ cwd: work, gzip: true }, ["OWASP-NodeGoat-abc1234"]);
}

describe("extractRepoTarball", () => {
    it("strips the top folder and drops symlinks", async () => {
        await extractRepoTarball(tarball(), out, DEFAULT_LIMITS);
        expect(await readdir(path.join(out, "app"))).toEqual(["server.js"]);
    });

    it("stops when there are too many entries", async () => {
        await expect(extractRepoTarball(tarball(), out, { ...DEFAULT_LIMITS, maxEntries: 2 })).rejects.toThrow(
            "more than 2 files",
        );
    });

    it("stops when the unpacked size is too big", async () => {
        await expect(extractRepoTarball(tarball(), out, { ...DEFAULT_LIMITS, maxExtractedBytes: 5 })).rejects.toThrow(
            "larger than 5 bytes unpacked",
        );
    });

    it("stops when the download is too big", async () => {
        await expect(extractRepoTarball(tarball().pipeThrough(byteLimit(10)), out, DEFAULT_LIMITS)).rejects.toThrow(
            "larger than 10 bytes",
        );
    });
});
