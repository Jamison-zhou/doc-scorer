import type { SampleCategory, SampleCategoryKey, SampleKpi, SampleRow } from "./samplesPanelTypes";

export function filterSamples(rows: SampleRow[], category: SampleCategoryKey): SampleRow[] {
  return category === "all" ? rows : rows.filter((row) => row.category === category);
}

export function sumExpectedIssues(rows: SampleRow[]): number {
  return rows.reduce((sum, row) => sum + row.expected_issues_count, 0);
}

export function formatSampleUploadedAt(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function getSampleEmptyMessage(rows: SampleRow[], category: SampleCategoryKey): string {
  return rows.length === 0 && category === "all"
    ? "还没有样本。后续阶段开放上传接口后再添加。"
    : "没有符合分类的样本。";
}

export function buildSampleKpis(rows: SampleRow[], categories: SampleCategory[]): SampleKpi[] {
  return [
    { label: "样本总数", value: String(rows.length), sub: `${categories.length} 个分类` },
    { label: "期望问题总数", value: String(sumExpectedIssues(rows)), sub: "所有样本标注的期望问题之和" },
    { label: "上次回归", value: "—", sub: "回归测试待接入" },
    { label: "通过率", value: "—", sub: "回归测试待接入" },
  ];
}
