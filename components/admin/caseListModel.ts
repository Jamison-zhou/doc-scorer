import {
  OUTCOME_COLOR as CASE_DETAIL_OUTCOME_COLOR,
  OUTCOME_LABEL as CASE_DETAIL_OUTCOME_LABEL,
  OUTCOMES,
  relativeTime,
} from "./cases/caseDetailModel";
import type { Outcome } from "./cases/caseDetailTypes";

export type { Outcome };

export type Source = "auto" | "manual";
export type CaseListOutcomeFilter = Outcome | "all";
export type CaseListHasSolutionFilter = "all" | "yes" | "no";

export interface CaseRow {
  id: string;
  title: string;
  client_name: string | null;
  industry_tag: string | null;
  outcome: Outcome;
  source: Source;
  created_at: string;
  updated_at: string;
  last_accessed_at: string | null;
  archived_at: string | null;
  has_solution: boolean;
  has_run: boolean;
  reviewer: { id: string; name: string; email: string | null } | null;
  owner: { id: string; name: string; email: string | null } | null;
  standard_module: { id: string; name: string } | null;
}

export interface OutcomeCounts {
  all: number;
  draft: number;
  standard: number;
  custom: number;
  failed: number;
}

export interface CaseListApiItem {
  id: string;
  title: string;
  client_name: string | null;
  industry_tag: string | null;
  outcome: Outcome;
  source: Source;
  created_at: string;
  updated_at: string;
  last_accessed_at: string | null;
  archived_at: string | null;
  solution_id: string | null;
  requirement_run_id: string | null;
  reviewer: { id: string; name: string; email: string | null } | null;
  owner: { id: string; name: string; email: string | null } | null;
  standard_module?: { id: string; name: string } | null;
}

export interface CaseListResponse {
  items: CaseListApiItem[];
  page: number;
  pageSize: number;
  total: number;
  archivedTotal: number;
}

export interface StandardModuleOption {
  id: string;
  name: string;
}

export interface CaseListKpi {
  k: string;
  v: string;
  unit: string;
  color: string;
}

export const CASE_LIST_OUTCOME_FILTERS: readonly CaseListOutcomeFilter[] = ["all", ...OUTCOMES];
export const CASE_LIST_HAS_SOLUTION_FILTERS: readonly CaseListHasSolutionFilter[] = ["all", "yes", "no"];

export const CASE_LIST_OUTCOME_LABEL: Record<CaseListOutcomeFilter, string> = {
  all: "全部",
  ...CASE_DETAIL_OUTCOME_LABEL,
};

export const CASE_LIST_OUTCOME_COLOR: Record<Outcome, string> = CASE_DETAIL_OUTCOME_COLOR;

const OUTCOME_SET = new Set<string>(OUTCOMES);

export function parseCaseListOutcomeFilter(value: string | null): CaseListOutcomeFilter {
  return value && OUTCOME_SET.has(value) ? (value as Outcome) : "all";
}

export function parseCaseListHasSolutionFilter(value: string | null): CaseListHasSolutionFilter {
  return value === "yes" || value === "no" ? value : "all";
}

export function buildCaseListUrlQueryString({
  outcomeFilter,
  searchDebounced,
  hasSolution,
  showArchived,
}: {
  outcomeFilter: CaseListOutcomeFilter;
  searchDebounced: string;
  hasSolution: CaseListHasSolutionFilter;
  showArchived: boolean;
}): string {
  const qs = new URLSearchParams();
  if (outcomeFilter !== "all") qs.set("outcome", outcomeFilter);
  if (searchDebounced) qs.set("q", searchDebounced);
  if (hasSolution !== "all") qs.set("hasSol", hasSolution);
  if (showArchived) qs.set("archived", "1");
  return qs.toString();
}

export function buildCaseListApiQueryString({
  outcomeFilter,
  searchDebounced,
  hasSolution,
  showArchived,
  standardModuleId,
  page,
  pageSize = 20,
}: {
  outcomeFilter: CaseListOutcomeFilter;
  searchDebounced: string;
  hasSolution: CaseListHasSolutionFilter;
  showArchived: boolean;
  standardModuleId: string | null;
  page: number;
  pageSize?: number;
}): string {
  const qs = new URLSearchParams();
  if (outcomeFilter !== "all") qs.set("outcome", outcomeFilter);
  if (searchDebounced) qs.set("search", searchDebounced);
  if (hasSolution !== "all") qs.set("hasSolution", hasSolution === "yes" ? "true" : "false");
  if (showArchived) qs.set("showArchived", "true");
  if (standardModuleId) qs.set("standardModuleId", standardModuleId);
  qs.set("pageSize", String(pageSize));
  qs.set("page", String(page));
  return qs.toString();
}

export function isCaseListInitialRequest({
  outcomeFilter,
  searchDebounced,
  hasSolution,
  showArchived,
  standardModuleId,
  page,
}: {
  outcomeFilter: CaseListOutcomeFilter;
  searchDebounced: string;
  hasSolution: CaseListHasSolutionFilter;
  showArchived: boolean;
  standardModuleId: string | null;
  page: number;
}): boolean {
  return (
    outcomeFilter === "all" &&
    !searchDebounced &&
    hasSolution === "all" &&
    !showArchived &&
    !standardModuleId &&
    page === 1
  );
}

export function mapCaseListApiItems(items: CaseListApiItem[]): CaseRow[] {
  return items.map((row) => ({
    id: row.id,
    title: row.title,
    client_name: row.client_name,
    industry_tag: row.industry_tag,
    outcome: row.outcome,
    source: row.source,
    created_at: row.created_at,
    updated_at: row.updated_at,
    last_accessed_at: row.last_accessed_at,
    archived_at: row.archived_at,
    has_solution: row.solution_id !== null,
    has_run: row.requirement_run_id !== null,
    reviewer: row.reviewer,
    owner: row.owner,
    standard_module: row.standard_module ?? null,
  }));
}

export function buildCaseListKpis(counts: OutcomeCounts): CaseListKpi[] {
  const standardPercent = counts.all > 0 ? Math.round((counts.standard / counts.all) * 100) : 0;

  return [
    { k: "全部案例", v: String(counts.all), unit: "篇", color: "var(--ink)" },
    { k: "已用标准", v: String(counts.standard), unit: `占 ${standardPercent}%`, color: "var(--sage)" },
    { k: "大量定制", v: String(counts.custom), unit: "篇", color: "oklch(0.55 0.15 70)" },
    { k: "待复盘", v: String(counts.draft), unit: "draft", color: "var(--ink-2)" },
    { k: "失败 / 被否", v: String(counts.failed), unit: "需复盘", color: "var(--terra)" },
  ];
}

export function getCaseListOutcomeLabel(outcome: CaseListOutcomeFilter): string {
  return CASE_LIST_OUTCOME_LABEL[outcome];
}

export function getCaseListOutcomeColor(outcome: Outcome): string {
  return CASE_LIST_OUTCOME_COLOR[outcome];
}

export function getCaseListOutcomeTagClass(outcome: Outcome): string {
  return {
    draft: "at-tag-q",
    standard: "at-tag-ok",
    custom: "at-tag-mid",
    failed: "at-tag-fail",
  }[outcome];
}

export function relativeCaseTime(isoStr: string, nowMs = Date.now()): string {
  return relativeTime(isoStr, nowMs);
}
