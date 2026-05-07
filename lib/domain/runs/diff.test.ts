/**
 * lib/domain/runs/diff.test.ts
 *
 * 覆盖 runs/diff.ts 的核心 pure 函数：
 *   diffIssues / flattenReport
 *
 * 引用: .review-log/20260507_audit_test_coverage.md 🔴 #3
 */

import { describe, it, expect } from "vitest";
import { diffIssues, flattenReport } from "./diff";
import type { Issue } from "../types";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function makeIssue(overrides: Partial<Issue> = {}): Issue {
  return {
    id: "i-default",
    detector: "D1_numeric_consistency",
    severity: "mid",
    scope: "single",
    affected_seqs: [1],
    evidence: "some evidence text here",
    message: "some message",
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// diffIssues
// ---------------------------------------------------------------------------

describe("diffIssues", () => {
  it("空 prev + 空 cur → all empty, summary zeros", () => {
    const result = diffIssues([], []);
    expect(result.added).toHaveLength(0);
    expect(result.removed).toHaveLength(0);
    expect(result.persisted).toHaveLength(0);
    expect(result.summary.delta_total).toBe(0);
  });

  it("cur has new issue prev does not → added", () => {
    const i = makeIssue({ id: "new1", evidence: "new evidence" });
    const result = diffIssues([i], []);
    expect(result.added).toHaveLength(1);
    expect(result.added[0].id).toBe("new1");
    expect(result.removed).toHaveLength(0);
    expect(result.persisted).toHaveLength(0);
  });

  it("prev has issue cur does not → removed", () => {
    const i = makeIssue({ id: "old1", evidence: "old evidence" });
    const result = diffIssues([], [i]);
    expect(result.removed).toHaveLength(1);
    expect(result.removed[0].id).toBe("old1");
    expect(result.added).toHaveLength(0);
    expect(result.persisted).toHaveLength(0);
  });

  it("same fingerprint in both → persisted", () => {
    const a = makeIssue({ id: "a", detector: "D1_numeric_consistency", affected_seqs: [1], evidence: "exact same evidence" });
    const b = { ...a, id: "b" }; // different id, same fingerprint
    const result = diffIssues([a], [b]);
    expect(result.persisted).toHaveLength(1);
    expect(result.added).toHaveLength(0);
    expect(result.removed).toHaveLength(0);
  });

  it("fingerprint uses evidence truncated to 30 chars — long evidence only differs after char 30 → same fingerprint", () => {
    const base = "12345678901234567890123456789012345"; // 35 chars, first 30 are same
    const a = makeIssue({ id: "a", evidence: base + "DIFFERENT" });
    const b = makeIssue({ id: "b", evidence: base + "XXXXXXXX" });
    // Both share same first 30 chars → same fingerprint → persisted
    const result = diffIssues([a], [b]);
    expect(result.persisted).toHaveLength(1);
    expect(result.added).toHaveLength(0);
    expect(result.removed).toHaveLength(0);
  });

  it("fingerprint uses evidence truncated to 30 chars — differ within first 30 → different fingerprint", () => {
    const a = makeIssue({ id: "a", evidence: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" }); // 31 A's
    const b = makeIssue({ id: "b", evidence: "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB" }); // 31 B's
    // First 30 chars differ
    const result = diffIssues([a], [b]);
    expect(result.added).toHaveLength(1);
    expect(result.removed).toHaveLength(1);
    expect(result.persisted).toHaveLength(0);
  });

  it("evidence undefined → fingerprint uses empty string, matches other undefined", () => {
    const a = makeIssue({ id: "a", evidence: undefined as unknown as string });
    const b = makeIssue({ id: "b", evidence: undefined as unknown as string });
    const result = diffIssues([a], [b]);
    expect(result.persisted).toHaveLength(1);
  });

  it("summary counts are correct with mixed results", () => {
    const persisted = makeIssue({ id: "p", evidence: "persisted evidence 12345" });
    const removed = makeIssue({ id: "r", severity: "high", evidence: "removed evidence 12345" });
    const added = makeIssue({ id: "a", severity: "high", evidence: "added new evidence xxxx" });
    const persistedCopy = { ...persisted, id: "p-copy" };

    const result = diffIssues([persistedCopy, added], [persisted, removed]);

    expect(result.added).toHaveLength(1);
    expect(result.removed).toHaveLength(1);
    expect(result.persisted).toHaveLength(1);
    expect(result.summary.added_count).toBe(1);
    expect(result.summary.removed_count).toBe(1);
    expect(result.summary.persisted_count).toBe(1);
    expect(result.summary.delta_total).toBe(0); // 1 added - 1 removed
    expect(result.summary.delta_high).toBe(1 - 1); // 1 added high, 1 removed high
  });

  it("delta_total: more added than removed → positive delta", () => {
    const a1 = makeIssue({ id: "a1", evidence: "add1 new evidence xxxxx" });
    const a2 = makeIssue({ id: "a2", evidence: "add2 new evidence xxxxx" });
    const result = diffIssues([a1, a2], []);
    expect(result.summary.delta_total).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// flattenReport
// ---------------------------------------------------------------------------

describe("flattenReport", () => {
  it("combines global_warnings and all group.issues", () => {
    const warn = makeIssue({ id: "w1" });
    const g1i1 = makeIssue({ id: "g1-i1" });
    const g1i2 = makeIssue({ id: "g1-i2" });
    const g2i1 = makeIssue({ id: "g2-i1" });
    const report = {
      global_warnings: [warn],
      requirement_groups: [
        { issues: [g1i1, g1i2] },
        { issues: [g2i1] },
      ],
    };
    const flat = flattenReport(report);
    expect(flat).toHaveLength(4);
    expect(flat.map((i) => i.id)).toEqual(["w1", "g1-i1", "g1-i2", "g2-i1"]);
  });

  it("empty report → empty array", () => {
    expect(flattenReport({})).toHaveLength(0);
    expect(flattenReport({ global_warnings: [], requirement_groups: [] })).toHaveLength(0);
  });

  it("groups with undefined issues are skipped gracefully", () => {
    const report = {
      global_warnings: [makeIssue({ id: "w1" })],
      requirement_groups: [
        { issues: undefined as unknown as Issue[] },
        { issues: [makeIssue({ id: "g1" })] },
      ],
    };
    const flat = flattenReport(report);
    expect(flat).toHaveLength(2);
  });
});
