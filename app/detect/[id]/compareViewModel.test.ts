import { describe, expect, it } from "vitest";
import type { HolisticReviewReport } from "@/lib/domain/detectors/d0_holisticReview";
import type { DetectionReport, Issue } from "@/lib/domain/types";
import {
  buildHolisticDiff,
  buildTaggedIssueDiff,
  countCompareRowsByTag,
  countHolisticItems,
  formatCompareDate,
  getVisibleCompareRows,
  hasHolisticCompareMode,
  holisticItemKey,
  orderCompareRows,
} from "./compareViewModel";

function makeIssue(overrides: Partial<Issue> = {}): Issue {
  return {
    id: "issue-default",
    detector: "D1_numeric_consistency",
    severity: "mid",
    scope: "single",
    affected_seqs: [1],
    evidence: "evidence",
    message: "message",
    ...overrides,
  };
}

function makeReport(issues: Issue[], globalWarnings: Issue[] = []): DetectionReport {
  return {
    project_name: "test",
    global_warnings: globalWarnings,
    requirement_groups: [{
      seq: 1,
      name: "需求 1",
      issues,
      severity_counts: { high: 0, mid: 0, low: 0 },
    }],
    meta: {
      total_issues: issues.length + globalWarnings.length,
      severity_counts: { high: 0, mid: 0, low: 0 },
      elapsed_ms: 0,
      llm_calls: 0,
      detector_versions: {},
    },
  };
}

describe("compareViewModel", () => {
  it("builds tagged issue diffs by reusing the domain issue key semantics", () => {
    const resolved = makeIssue({ id: "resolved", message: "old only" });
    const persisted = makeIssue({ id: "persisted-old", message: "same content" });
    const introduced = makeIssue({ id: "introduced", message: "new only" });

    const diff = buildTaggedIssueDiff(
      makeReport([resolved, persisted]),
      makeReport([{ ...persisted, id: "persisted-new" }, introduced]),
    );

    expect(diff.map((row) => [row.tag, row.issue.id])).toEqual([
      ["resolved", "resolved"],
      ["unchanged", "persisted-new"],
      ["new", "introduced"],
    ]);
  });

  it("builds holistic diffs from theme, severity, title, and evidence keys", () => {
    const oldReport: HolisticReviewReport = {
      themes: [{
        title: "一、基础信息",
        items: [
          { title: "旧版问题", severity: "high", evidence: "旧证据" },
          { title: "持续问题", severity: "mid", evidence: "同一证据" },
        ],
      }],
    };
    const newReport: HolisticReviewReport = {
      themes: [{
        title: "一、基础信息",
        items: [
          { title: "持续问题", severity: "mid", evidence: "同一证据" },
          { title: "新版问题", severity: "low", evidence: "新证据" },
        ],
      }],
    };

    expect(holisticItemKey("一、基础信息", oldReport.themes[0]!.items[1]!)).toBe(
      holisticItemKey("一、基础信息", newReport.themes[0]!.items[0]!),
    );
    expect(buildHolisticDiff(oldReport, newReport).map((row) => [row.tag, row.item.title])).toEqual([
      ["resolved", "旧版问题"],
      ["unchanged", "持续问题"],
      ["new", "新版问题"],
    ]);
  });

  it("counts holistic items and detects holistic comparison mode", () => {
    const empty: HolisticReviewReport = { themes: [] };
    const report: HolisticReviewReport = {
      themes: [
        { title: "A", items: [{ title: "1" }, { title: "2" }] },
        { title: "B", items: [{ title: "3" }] },
      ],
    };

    expect(countHolisticItems(null)).toBe(0);
    expect(countHolisticItems(report)).toBe(3);
    expect(hasHolisticCompareMode(empty, null)).toBe(false);
    expect(hasHolisticCompareMode(empty, report)).toBe(true);
  });

  it("filters, counts, and orders rows by tag for the compare list", () => {
    const rows = [
      { tag: "resolved" as const, value: "r" },
      { tag: "new" as const, value: "n" },
      { tag: "unchanged" as const, value: "u" },
    ];

    expect(getVisibleCompareRows(rows, "all").map((row) => row.value)).toEqual(["r", "n", "u"]);
    expect(getVisibleCompareRows(rows, "new").map((row) => row.value)).toEqual(["n"]);
    expect(countCompareRowsByTag(rows)).toEqual({ resolved: 1, unchanged: 1, new: 1 });
    expect(orderCompareRows(rows).map((row) => row.value)).toEqual(["n", "u", "r"]);
  });

  it("formats compare timestamps for compact headers", () => {
    expect(formatCompareDate("2026-05-31T08:09:00")).toBe("2026-05-31 08:09");
  });
});
