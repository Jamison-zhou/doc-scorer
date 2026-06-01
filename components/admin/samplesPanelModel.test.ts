import { describe, expect, it } from "vitest";
import {
  buildSampleKpis,
  filterSamples,
  formatSampleUploadedAt,
  getSampleEmptyMessage,
  sumExpectedIssues,
} from "./samplesPanelModel";
import type { SampleCategory, SampleRow } from "./samplesPanelTypes";

const rows: SampleRow[] = [
  {
    id: "a",
    name: "合同样本",
    category: "合同",
    storage_path: "samples/a.docx",
    expected_issues_count: 2,
    uploaded_by: "admin",
    uploaded_at: "2026-05-31T01:02:00",
  },
  {
    id: "b",
    name: "食堂样本",
    category: "食堂",
    storage_path: "samples/b.docx",
    expected_issues_count: 3,
    uploaded_by: "admin",
    uploaded_at: "2026-05-31T02:03:00",
  },
];

const categories: SampleCategory[] = [
  { name: "合同", count: 1 },
  { name: "食堂", count: 1 },
];

describe("samplesPanelModel", () => {
  it("filters rows by category", () => {
    expect(filterSamples(rows, "all")).toEqual(rows);
    expect(filterSamples(rows, "合同").map((row) => row.id)).toEqual(["a"]);
  });

  it("summarizes sample KPI values", () => {
    expect(sumExpectedIssues(rows)).toBe(5);
    expect(buildSampleKpis(rows, categories)).toEqual([
      { label: "样本总数", value: "2", sub: "2 个分类" },
      { label: "期望问题总数", value: "5", sub: "所有样本标注的期望问题之和" },
      { label: "上次回归", value: "—", sub: "回归测试待接入" },
      { label: "通过率", value: "—", sub: "回归测试待接入" },
    ]);
  });

  it("formats uploaded timestamps", () => {
    expect(formatSampleUploadedAt("2026-05-31T01:02:00")).toBe("2026-05-31 01:02");
  });

  it("returns the right empty-state message", () => {
    expect(getSampleEmptyMessage([], "all")).toBe("还没有样本。后续阶段开放上传接口后再添加。");
    expect(getSampleEmptyMessage(rows, "缺失分类")).toBe("没有符合分类的样本。");
  });
});
