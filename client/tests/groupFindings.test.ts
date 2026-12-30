import { describe, expect, it } from "vitest";
import { countStatuses, groupFindings, type GroupableFinding } from "../src/lib/groupFindings";

/** Small factory so each test only spells out what it cares about. */
function finding(overrides: Partial<GroupableFinding> & Pick<GroupableFinding, "_id">): GroupableFinding {
  return {
    ruleId: "reflected-xss",
    title: "Reflected XSS",
    severity: "medium",
    status: "open",
    url: `https://demo.test/${overrides._id}?q=`,
    ...overrides,
  };
}

describe("groupFindings", () => {
  it("returns no groups for no findings", () => {
    expect(groupFindings([])).toEqual([]);
  });

  it("folds the same rule, title and severity at different URLs into one group", () => {
    const nine = Array.from({ length: 9 }, (_, i) => finding({ _id: String(i) }));
    const groups = groupFindings(nine);

    expect(groups).toHaveLength(1);
    expect(groups[0]?.findings).toHaveLength(9);
    expect(groups[0]?.title).toBe("Reflected XSS");
  });

  it("keeps different titles of one template apart (e.g. two matchers)", () => {
    const groups = groupFindings([
      finding({ _id: "a", ruleId: "open-redirect", title: "Open Redirect - Bypass" }),
      finding({ _id: "b", ruleId: "open-redirect", title: "Open Redirect - Detection" }),
    ]);
    expect(groups).toHaveLength(2);
  });

  it("keeps the same rule with a different severity apart", () => {
    const groups = groupFindings([finding({ _id: "a" }), finding({ _id: "b", severity: "high" })]);
    expect(groups).toHaveLength(2);
  });

  it("keeps the order of each group's first member", () => {
    const groups = groupFindings([
      finding({ _id: "1", ruleId: "sqli", title: "SQLi", severity: "critical" }),
      finding({ _id: "2" }),
      finding({ _id: "3", ruleId: "sqli", title: "SQLi", severity: "critical" }),
    ]);
    expect(groups.map((g) => g.ruleId)).toEqual(["sqli", "reflected-xss"]);
    expect(groups[0]?.findings.map((f) => f._id)).toEqual(["1", "3"]);
  });

  it("counts statuses per group", () => {
    const groups = groupFindings([
      finding({ _id: "1" }),
      finding({ _id: "2", status: "closed" }),
      finding({ _id: "3", status: "closed" }),
    ]);
    expect(groups[0]?.statusCounts).toEqual({ open: 1, closed: 2, ignored: 0 });
  });

  it("does not change the input array", () => {
    const input = [finding({ _id: "1" }), finding({ _id: "2" })] as const;
    const copy = structuredClone(input);
    groupFindings(input);
    expect(input).toEqual(copy);
  });
});

describe("countStatuses", () => {
  it("returns zeros for every status when empty", () => {
    expect(countStatuses([])).toEqual({ open: 0, closed: 0, ignored: 0 });
  });
});
