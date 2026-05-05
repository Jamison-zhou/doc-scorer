/**
 * POST /api/admin/cases/[id]/generate-breakdown
 *
 * PM 在 case 详情页点 [生成 B 级需求清单] 触发。
 * 流程:
 *   1. 拿 case + 关联的 run.extracted_text(全文 + 图占位)+ run.requirement_run.file
 *   2. 调 runRequirementsBreakdown LLM(用 v3.0 内置 prompt)
 *   3. 写回 case.requirements_breakdown + breakdown_generated_at + breakdown_generated_by
 *
 * 要求:
 *   - case 必须有 requirement_run(没 run 不能生成,manual case 用 manual_requirement 也行)
 *   - 重复触发 = 覆盖(用户也能手动 [🔄 重新生成])
 *
 * 错误:
 *   404 NOT_FOUND        case 不存在
 *   400 NO_SOURCE_TEXT   case 没 requirement_run 也没 manual_requirement
 *   500 LLM_FAILED       LLM 调用挂掉
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { createLLMFromActiveConfig } from "@/lib/platform/llm";
import { runRequirementsBreakdown } from "@/lib/domain/requirementsBreakdown";

type RouteCtx = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:cases");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  const c = await db.projectCase.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      manual_requirement: true,
      requirement_run: {
        select: {
          id: true,
          extracted_text: true,
          detection_report: true,
        },
      },
    },
  });
  if (!c) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  // 优先 run.extracted_text,fallback 到 manual_requirement
  const fullText = c.requirement_run?.extracted_text ?? c.manual_requirement ?? "";
  if (fullText.trim().length < 50) {
    return NextResponse.json(
      { error: "NO_SOURCE_TEXT", message: "无可用需求文本(run 没存全文 / manual 文本太短)" },
      { status: 400 },
    );
  }

  // project_name 优先从 detection_report 拿,否则用 case.title
  const reportProjectName =
    c.requirement_run?.detection_report &&
    typeof c.requirement_run.detection_report === "object" &&
    !Array.isArray(c.requirement_run.detection_report)
      ? (c.requirement_run.detection_report as Record<string, unknown>).project_name
      : null;
  const projectName = typeof reportProjectName === "string" ? reportProjectName : c.title;

  // 调 LLM (跟 D0 同一个 active config,不需要单独配)
  let llm;
  try {
    llm = await createLLMFromActiveConfig();
  } catch (e) {
    return NextResponse.json(
      { error: "LLM_NOT_CONFIGURED", message: (e as Error).message },
      { status: 500 },
    );
  }

  const breakdown = await runRequirementsBreakdown(fullText, projectName, llm);
  if (!breakdown) {
    return NextResponse.json(
      { error: "LLM_FAILED", message: "LLM 综述生成失败,请重试或检查 LLM 配置" },
      { status: 500 },
    );
  }

  const generated_by = a.session.user.email ?? a.session.user.name ?? "admin";
  await db.projectCase.update({
    where: { id: c.id },
    data: {
      requirements_breakdown: breakdown as unknown as object,
      breakdown_generated_at: new Date(),
      breakdown_generated_by: generated_by,
    },
  });

  return NextResponse.json({ ok: true, breakdown });
}
