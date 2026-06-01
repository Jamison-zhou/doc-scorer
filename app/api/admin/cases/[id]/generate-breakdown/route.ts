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
import * as breakdownModel from "./caseGenerateBreakdownRouteModel";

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
  if (!c) return NextResponse.json(breakdownModel.buildCaseBreakdownNotFoundBody(), { status: 404 });

  const fullText = breakdownModel.getCaseBreakdownSourceText(c);
  if (!breakdownModel.hasUsableCaseBreakdownSourceText(fullText)) {
    return NextResponse.json(
      breakdownModel.buildCaseBreakdownNoSourceTextBody(),
      { status: 400 },
    );
  }

  const projectName = breakdownModel.getCaseBreakdownProjectName(c);

  // 调 LLM (跟 D0 同一个 active config,不需要单独配)
  let llm;
  try {
    llm = await createLLMFromActiveConfig();
  } catch (e) {
    return NextResponse.json(
      breakdownModel.buildCaseBreakdownLlmNotConfiguredBody(e),
      { status: 500 },
    );
  }

  const breakdown = await runRequirementsBreakdown(fullText, projectName, llm);
  if (!breakdown) {
    return NextResponse.json(
      breakdownModel.buildCaseBreakdownLlmFailedBody(),
      { status: 500 },
    );
  }

  const generated_by = breakdownModel.getCaseBreakdownGeneratedBy(a.session.user);
  await db.projectCase.update({
    where: { id: c.id },
    data: breakdownModel.buildCaseBreakdownUpdateData(breakdown, generated_by),
  });

  return NextResponse.json(breakdownModel.buildCaseBreakdownSuccessBody(breakdown));
}
