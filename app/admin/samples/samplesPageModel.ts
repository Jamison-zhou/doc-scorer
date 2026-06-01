import type { SampleCategory, SampleRow } from "@/components/admin/samplesPanelTypes";

export interface SampleRecord {
  id: string;
  name: string;
  category: string;
  storage_path: string;
  expected_issues: unknown;
  uploaded_by: string;
  uploaded_at: Date;
}

export function countExpectedIssues(value: unknown): number {
  if (Array.isArray(value)) return value.length;

  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (Array.isArray(obj.issues)) return obj.issues.length;
    return Object.keys(obj).length;
  }

  return 0;
}

export function toSampleRow(sample: SampleRecord): SampleRow {
  return {
    id: sample.id,
    name: sample.name,
    category: sample.category,
    storage_path: sample.storage_path,
    expected_issues_count: countExpectedIssues(sample.expected_issues),
    uploaded_by: sample.uploaded_by,
    uploaded_at: sample.uploaded_at.toISOString(),
  };
}

export function buildSampleCategories(
  rows: Array<Pick<SampleRow, "category">>,
): SampleCategory[] {
  const byCategory = new Map<string, number>();
  rows.forEach((row) => {
    byCategory.set(row.category, (byCategory.get(row.category) ?? 0) + 1);
  });

  return Array.from(byCategory, ([name, count]) => ({ name, count }));
}

export function buildSamplesPageData(samples: SampleRecord[]): {
  rows: SampleRow[];
  categories: SampleCategory[];
} {
  const rows = samples.map(toSampleRow);

  return {
    rows,
    categories: buildSampleCategories(rows),
  };
}
