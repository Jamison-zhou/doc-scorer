import { describe, it, expect } from "vitest";
import { sanitizeProposals } from "./sanitize";

describe("sanitizeProposals", () => {
  it("剔除非法 seq", () => {
    const { clean, dropped } = sanitizeProposals(
      [{ seq: 99, proposed: { name: "n", description: "d", reason: "r" }, related_issue_ids: [], notes: "" }],
      new Set([1, 2, 3]),
    );
    expect(clean).toEqual([]);
    expect(dropped).toHaveLength(1);
    expect(dropped[0].reason).toMatch(/不在有效/);
  });

  it("剔除 description 为空", () => {
    const { clean } = sanitizeProposals(
      [{ seq: 1, proposed: { name: "n", description: "  ", reason: "r" }, related_issue_ids: [], notes: "" }],
      new Set([1]),
    );
    expect(clean).toEqual([]);
  });

  it("正常通过", () => {
    const { clean, dropped } = sanitizeProposals(
      [{ seq: 1, proposed: { name: "n", description: "d", reason: "r" }, related_issue_ids: [0, 1], notes: "x" }],
      new Set([1]),
    );
    expect(clean).toHaveLength(1);
    expect(dropped).toEqual([]);
  });

  it("非数组输入返回空", () => {
    expect(sanitizeProposals(null, new Set([1])).clean).toEqual([]);
    expect(sanitizeProposals(undefined, new Set([1])).clean).toEqual([]);
  });
});
