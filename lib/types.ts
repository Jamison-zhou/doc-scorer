// lib/types.ts
// P2 task 22：旧评分类型已全部删除。新业务类型在 lib/domain/types.ts。
// 此文件保留作 re-export 入口；后续模块可继续 `from "@/lib/types"`，无破坏面。
export type {
  Platform, Severity, DetectorId, IssueScope,
  Requirement, ExtractedDoc, Issue, RequirementGroup, DetectionReport,
} from "./domain/types";
