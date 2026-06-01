import type { Severity } from "@/lib/domain/types";

export const SEV_LABEL: Record<Severity, string> = {
  high: "需修正",
  mid: "建议修改",
  low: "可优化",
};

const DETECTOR_LABEL: Record<string, string> = {
  D0_holistic_review: "全文复核",
  D1_numeric_consistency: "数值一致性",
  D2_pronoun_anchoring: "代词指代",
  D3_unit_dimension: "量纲单位",
  D4_term_consistency: "术语一致性",
  D5_acronym_definition: "缩写定义",
  D6_internal_link: "内部链接",
  D7_structure_integrity: "结构完整性",
  D8_quantifier: "量词使用",
};

export function detectorLabel(id: string): string {
  return DETECTOR_LABEL[id] ?? id.replace(/^D\d+_/, "").replace(/_/g, " ");
}
