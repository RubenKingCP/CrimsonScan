import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ScanDocument } from "../../src/model/Scan.js";

// Test: processScan in src/scanner/runner.ts (models and scanners are faked, no database)

type Row = Readonly<Record<string, unknown>>;

const mocks = vi.hoisted(() => ({
  findingFind: vi.fn(),
  bulkWrite: vi.fn(),
}));

vi.mock("../../src/scanner/pipeline.js", () => ({ runScanPipeline: async () => [] }));
vi.mock("../../src/model/Scan.js", () => ({
  Scan: { find: () => ({ lean: async () => [{ _id: "old-scan" }] }), deleteMany: vi.fn() },
}));
vi.mock("../../src/model/Finding.js", () => ({
  Finding: { find: mocks.findingFind, bulkWrite: mocks.bulkWrite, deleteMany: vi.fn() },
}));

const { processScan } = await import("../../src/scanner/runner.js");

const URL = "https://example.com";
const RULE = "http-missing-security-headers";
const CSP = "HTTP Missing Security Headers: content-security-policy";
const HSTS = "HTTP Missing Security Headers: strict-transport-security";

/** Fake query result. Like MongoDB, returns only the projected fields. */
function fakeQuery(rows: readonly Row[], projection: Row) {
  const picked = rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k in projection)));
  const query = { sort: () => query, lean: async () => picked };
  return query;
}

/** Runs a rescan and returns the ids of the new findings that got an old mark. */
async function rescan(oldMarked: readonly Row[], fresh: readonly Row[]): Promise<Row[]> {
  mocks.findingFind.mockImplementation((filter: Row, projection: Row) =>
    fakeQuery(filter["scanId"] === "new-scan" ? fresh : oldMarked, projection),
  );
  const scan = { _id: "new-scan", save: async () => undefined } as unknown as ScanDocument;
  await processScan(scan);

  const ops = (mocks.bulkWrite.mock.calls[0]?.[0] ?? []) as {
    updateOne: { filter: { _id: string }; update: { $set: { status: string } } };
  }[];
  return ops.map((op) => ({ id: op.updateOne.filter._id, status: op.updateOne.update.$set.status }));
}

describe("processScan: marks from older scans", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not spread a mark to another finding of the same rule and URL", async () => {
    const marked = await rescan(
      [{ _id: "o1", ruleId: RULE, title: CSP, url: URL, status: "ignored" }],
      [
        { _id: "n1", ruleId: RULE, title: CSP, url: URL },
        { _id: "n2", ruleId: RULE, title: HSTS, url: URL },
      ],
    );

    expect(marked).toEqual([{ id: "n1", status: "ignored" }]);
  });

  it("keeps different marks of the same rule and URL apart", async () => {
    const marked = await rescan(
      [
        { _id: "o1", ruleId: RULE, title: CSP, url: URL, status: "ignored" },
        { _id: "o2", ruleId: RULE, title: HSTS, url: URL, status: "closed" },
      ],
      [
        { _id: "n1", ruleId: RULE, title: CSP, url: URL },
        { _id: "n2", ruleId: RULE, title: HSTS, url: URL },
      ],
    );

    expect(marked).toEqual([
      { id: "n1", status: "ignored" },
      { id: "n2", status: "closed" },
    ]);
  });
});
