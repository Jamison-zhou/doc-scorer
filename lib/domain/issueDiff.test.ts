/**
 * lib/domain/issueDiff.test.ts
 *
 * 覆盖 issueDiff.ts 的核心 pure 函数：
 *   issueKey / buildIssueDiff / computeAdoptionRate
 *
 * 引用: .review-log/20260507_audit_test_coverage.md 🔴 #3
 */

import { describe, it, expect } from "vitest";
import { issueKey, buildIssueDiff, computeAdoptionRate, flattenIssues } from "./issueDiff";
import type { Issue, DetectionReport } from "./types";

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
    evidence: "some evidence text",
    message: "some message text",
    ...overrides,
  };
}

function makeReport(issues: Issue[], globalWarnings: Issue[] = []): DetectionReport {
  return {
    project_name: "test",
    global_warnings: globalWarnings,
    requirement_groups: [
      {
        seq: 1,
        name: "Req 1",
        issues,
        severity_counts: { high: 0, mid: 0, low: 0 },
      },
    ],
    meta: {
      total_issues: issues.length + globalWarnings.length,
      severity_counts: { high: 0, mid: 0, low: 0 },
      elapsed_ms: 0,
      llm_calls: 0,
      detector_versions: {},
    },
  };
}

// ---------------------------------------------------------------------------
// issueKey
// ---------------------------------------------------------------------------

describe("issueKey", () => {
  it("同一内容的 issue 生成相同 key（稳定性）", () => {
    const base = makeIssue({
      detector: "D1_numeric_consistency",
      affected_seqs: [1, 2],
      message: "abc".repeat(20), // > 80 chars
    });
    const clone = { ...base, id: "different-id" }; // id 不同，其余相同
    expect(issueKey(base)).toBe(issueKey(clone));
  });

  it("affected_seqs 顺序不同 → 同 key（排序后比较）", () => {
    const a = makeIssue({ affected_seqs: [3, 1, 2] });
    const b = makeIssue({ affected_seqs: [1, 2, 3] });
    expect(issueKey(a)).toBe(issueKey(b));
  });

  it("message 超过 80 字符时截断到 80 字", () => {
    const long = "x".repeat(100);
    const a = makeIssue({ message: long });
    const b = makeIssue({ message: long.slice(0, 80) });
    expect(issueKey(a)).toBe(issueKey(b));
  });

  it("detector 不同 → 不同 key", () => {
    const a = makeIssue({ detector: "D1_numeric_consistency" });
    const b = makeIssue({ detector: "D2_term_drift" });
    expect(issueKey(a)).not.toBe(issueKey(b));
  });

  it("evidence 不影响 key（key 只用 message）", () => {
    const a = makeIssue({ evidence: "evidence A", message: "same message" });
    const b = makeIssue({ evidence: "evidence B", message: "same message" });
    expect(issueKey(a)).toBe(issueKey(b));
  });
});

// ---------------------------------------------------------------------------
// buildIssueDiff
// ---------------------------------------------------------------------------

describe("buildIssueDiff", () => {
  it("issue 在旧版中有、新版中无 → resolved", () => {
    const issue = makeIssue({ id: "x1", message: "old only" });
    const oldReport = makeReport([issue]);
    const newReport = makeReport([]); // new has no issues
    const diff = buildIssueDiff(oldReport, newReport);
    expect(diff.resolved).toHaveLength(1);
    expect(diff.resolved[0].id).toBe("x1");
    expect(diff.unchanged).toHaveLength(0);
    expect(diff.introduced).toHaveLength(0);
  });

  it("issue 在两版都有 → unchanged", () => {
    const issue = makeIssue({ id: "x2", message: "common issue" });
    const clone = { ...issue, id: "x2-clone" }; // same content, different id
    const oldReport = makeReport([issue]);
    const newReport = makeReport([clone]);
    const diff = buildIssueDiff(oldReport, newReport);
    expect(diff.unchanged).toHaveLength(1);
    expect(diff.resolved).toHaveLength(0);
    expect(diff.introduced).toHaveLength(0);
  });

  it("issue 在旧版中无、新版中有 → introduced", () => {
    const issue = makeIssue({ id: "x3", message: "new issue" });
    const oldReport = makeReport([]);
    const newReport = makeReport([issue]);
    const diff = buildIssueDiff(oldReport, newReport);
    expect(diff.introduced).toHaveLength(1);
    expect(diff.introduced[0].id).toBe("x3");
    expect(diff.resolved).toHaveLength(0);
    expect(diff.unchanged).toHaveLength(0);
  });

  it("混合场景：resolved / unchanged / introduced 三分类正确", () => {
    const resolved = makeIssue({ id: "r1", message: "will be resolved" });
    const persisted = makeIssue({ id: "p1", message: "persisted issue" });
    const introduced = makeIssue({ id: "n1", message: "newly introduced" });
    const persistedClone = { ...persisted, id: "p1-clone" };

    const oldReport = makeReport([resolved, persisted]);
    const newReport = makeReport([persistedClone, introduced]);
    const diff = buildIssueDiff(oldReport, newReport);

    expect(diff.resolved).toHaveLength(1);
    expect(diff.unchanged).toHaveLength(1);
    expect(diff.introduced).toHaveLength(1);
    expect(diff.resolved[0].id).toBe("r1");
    expect(diff.unchanged[0].id).toBe("p1-clone");
    expect(diff.introduced[0].id).toBe("n1");
  });

  it("两版都空 → 三个数组都空", () => {
    const diff = buildIssueDiff(makeReport([]), makeReport([]));
    expect(diff.resolved).toHaveLength(0);
    expect(diff.unchanged).toHaveLength(0);
    expect(diff.introduced).toHaveLength(0);
  });

  it("global_warnings 也参与差异计算", () => {
    const warn = makeIssue({ id: "gw1", message: "global warning" });
    const oldReport = makeReport([], [warn]);
    const newReport = makeReport([], []); // warning resolved
    const diff = buildIssueDiff(oldReport, newReport);
    expect(diff.resolved).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// computeAdoptionRate
// ---------------------------------------------------------------------------

describe("computeAdoptionRate", () => {
  it("旧版无 issue → 返回 null（无意义计算）", () => {
    const rate = computeAdoptionRate(makeReport([]), makeReport([]));
    expect(rate).toBeNull();
  });

  it("旧版所有 issue 已解决 → 返回 1.0", () => {
    const oldReport = makeReport([
      makeIssue({ id: "a", message: "issue a" }),
      makeIssue({ id: "b", message: "issue b" }),
    ]);
    const newReport = makeReport([]); // all resolved
    expect(computeAdoptionRate(oldReport, newReport)).toBe(1.0);
  });

  it("部分解决 → 返回正确比例", () => {
    const i1 = makeIssue({ id: "i1", message: "issue 1" });
    const i2 = makeIssue({ id: "i2", message: "issue 2" });
    const i2clone = { ...i2, id: "i2-clone" }; // i2 persists, i1 resolved
    const oldReport = makeReport([i1, i2]);
    const newReport = makeReport([i2clone]);
    const rate = computeAdoptionRate(oldReport, newReport);
    // 1 resolved out of 2 = 0.5
    expect(rate).toBeCloseTo(0.5);
  });

  it("无 issue 被解决 → 返回 0", () => {
    const i1 = makeIssue({ id: "i1", message: "issue 1" });
    const i1clone = { ...i1, id: "i1-clone" };
    const oldReport = makeReport([i1]);
    const newReport = makeReport([i1clone]); // persists, nothing resolved
    expect(computeAdoptionRate(oldReport, newReport)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// flattenIssues
// ---------------------------------------------------------------------------

describe("flattenIssues", () => {
  it("拍平 global_warnings 和 requirement_groups issues", () => {
    const warn = makeIssue({ id: "w1" });
    const groupIssue = makeIssue({ id: "g1" });
    const report = makeReport([groupIssue], [warn]);
    const flat = flattenIssues(report);
    expect(flat).toHaveLength(2);
    expect(flat.map((i) => i.id)).toContain("w1");
    expect(flat.map((i) => i.id)).toContain("g1");
  });
});
