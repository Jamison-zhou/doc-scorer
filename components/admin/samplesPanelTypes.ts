export interface SampleRow {
  id: string;
  name: string;
  category: string;
  storage_path: string;
  expected_issues_count: number;
  uploaded_by: string;
  uploaded_at: string;
}

export interface SampleCategory {
  name: string;
  count: number;
}

export type SampleCategoryKey = "all" | string;

export interface SampleKpi {
  label: string;
  value: string;
  sub: string;
}
