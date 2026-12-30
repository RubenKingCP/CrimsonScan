import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ParsedFinding } from "../../src/types/findings.js";

// The real scanners spawn nuclei/katana. Replace them with fakes so the test only
// checks the ORDER of the phases the pipeline reports.
vi.mock("../../src/scanner/nuclei.js", () => ({ runNuclei: vi.fn(async (): Promise<ParsedFinding[]> => []) }));
vi.mock("../../src/scanner/katana.js", () => ({ runKatana: vi.fn(async (): Promise<string[]> => []) }));
vi.mock("../../src/scanner/nucleiDast.js", () => ({ runNucleiDast: vi.fn(async (): Promise<ParsedFinding[]> => []) }));
vi.mock("../../src/config/env.js", () => ({ env: { KATANA_HEADLESS: false } }));

const { runScanPipeline } = await import("../../src/scanner/pipeline.js");
const { runKatana } = await import("../../src/scanner/katana.js");

const TARGET = "https://example.com";

/** Runs the pipeline and returns the phases it reported, in order. */
async function phasesFor(type: "light" | "standard"): Promise<readonly string[]> {
  const seen: string[] = [];
  await runScanPipeline(TARGET, type, async (phase): Promise<void> => {
    seen.push(phase);
  });
  return seen;
}

describe("runScanPipeline phases", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reports only the quick phase for a light scan", async () => {
    expect(await phasesFor("light")).toEqual(["quick"]);
  });

  it("reports quick, crawl and dast for a standard scan", async () => {
    expect(await phasesFor("standard")).toEqual(["quick", "crawl", "dast"]);
  });

  it("stops at crawl when the crawl fails, and still returns the light results", async () => {
    vi.mocked(runKatana).mockRejectedValueOnce(new Error("katana crashed"));
    vi.spyOn(console, "error").mockImplementation((): void => {});

    expect(await phasesFor("standard")).toEqual(["quick", "crawl"]);
  });

  it("works without a listener", async () => {
    await expect(runScanPipeline(TARGET, "standard")).resolves.toEqual([]);
  });
});
