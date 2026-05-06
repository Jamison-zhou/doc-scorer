/**
 * lib/domain/cases/schemas.ts
 *
 * Phase A 知识库 — ProjectCase / Solution 的 zod schemas (admin API + 业务端 API 共用)
 *
 * Schema 设计要点:
 *   - title 必填,1~120 字
 *   - 至少一个需求源:requirement_run_id 或 manual_requirement (createSchema 用 superRefine)
 *   - outcome ∈ enum,industry_tag 自由文本
 *   - solution_text 可选,creation 时直接贴文本就建 manual Solution
 */

import { z } from "zod";

export const CASE_OUTCOMES = ["draft", "standard", "custom", "failed"] as const;
export const CASE_SOURCES = ["auto", "manual"] as const;
export const SOLUTION_SOURCES = ["paired", "manual"] as const;

const titleField = z.string().trim().min(1, "title required").max(120);
const optionalText = z.string().trim().min(1).max(20_000).optional();

/** POST /api/admin/cases — 手动新建 case */
export const caseCreateSchema = z
  .object({
    title: titleField,
    requirement_run_id: z.string().min(1).optional(),
    manual_requirement: optionalText,
    client_name: z.string().trim().min(1).max(120).optional(),
    solution_text: optionalText, // 贴方案文本 → 建 manual Solution + attach
  })
  .superRefine((val, ctx) => {
    if (!val.requirement_run_id && !val.manual_requirement) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "至少提供 requirement_run_id 或 manual_requirement 之一",
        path: ["manual_requirement"],
      });
    }
  });

/** PATCH /api/admin/cases/[id] — 更新 metadata + outcome */
export const caseUpdateSchema = z
  .object({
    title: titleField.optional(),
    client_name: z.string().trim().max(120).optional(),
    // industry_tag 已删除
    outcome: z.enum(CASE_OUTCOMES).optional(),
    outcome_note: z.string().trim().max(20_000).optional(),
    owner_id: z.string().min(1).nullable().optional(), // null = 清除负责人
    archived_at: z.null().optional(), // null = 恢复归档案例
    standard_module_id: z.string().min(1).nullable().optional(), // 新增
  })
  .refine((d) => Object.keys(d).length > 0, { message: "no fields to update" });

/** POST /api/admin/cases/[id]/attach-solution — admin 视角补方案文本 */
export const attachSolutionAdminSchema = z.object({
  text: z.string().trim().min(1, "solution text required").max(50_000),
  title: z.string().trim().min(1).max(120).optional(), // 缺省取 case.title + " - 方案"
});

/** GET /api/admin/cases — 列表 query 校验 */
export const caseListQuerySchema = z.object({
  outcome: z.array(z.enum(CASE_OUTCOMES)).optional(),
  industry: z.string().trim().min(1).optional(),
  hasSolution: z.enum(["true", "false"]).optional(),
  search: z.string().trim().min(1).max(80).optional(),
  showArchived: z.enum(["true", "false"]).default("false"), // 默认隐藏归档
  standardModuleId: z.string().min(1).optional(), // 新增
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type CaseCreateInput = z.infer<typeof caseCreateSchema>;
export type CaseUpdateInput = z.infer<typeof caseUpdateSchema>;
export type AttachSolutionAdminInput = z.infer<typeof attachSolutionAdminSchema>;
export type CaseListQuery = z.infer<typeof caseListQuerySchema>;
