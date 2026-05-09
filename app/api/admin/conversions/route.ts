/**
 * /api/admin/conversions
 *
 * POST: 从一个 0-issue 的 DetectionRun 触发"需求转换"。
 *       - 创建 / 覆盖 RequirementConversion 行 (run_id 唯一)
 *       - 同步调 runRequirementsBreakdown LLM (60-120s)
 *       - 成功: status=completed + output 写回; 失败: status=failed + error_message
 *
 * GET:  转换历史列表 (分页), 给 /admin/conversions 列表页用。
 *
 * 权限: module:conversions (admin / pm)
 *
 * 跟 /api/admin/cases/[id]/generate-breakdown 的差异:
 *   - 此接口直接挂 DetectionRun, 不走 ProjectCase
 *   - 只允许 total_issues=0 的 run (售前已经修干净的稿)
 *   - prompt 字段写回, 留痕未来 prompt 改动后能区分
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { createLLMFromActiveConfig } from "@/lib/platform/llm";
import {
  runRequirementsBreakdown,
  BREAKDOWN_SYSTEM_PROMPT,
} from "@/lib/domain/requirementsBreakdown";

export async function POST(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:conversions");
  if (!a.ok) return a.response;

  let body: { runId?: string };
  try {
    body = (await req.json()) as { runId?: string };
  } catch {
    return NextResponse.json(
      { error: "BAD_REQUEST", message: "请求体不是合法 JSON" },
      { status: 400 },
    );
  }
  const runId = body.runId?.trim();
  if (!runId) {
    return NextResponse.json(
      { error: "MISSING_RUN_ID", message: "缺少 runId" },
      { status: 400 },
    );
  }

  // 取 run + 必要字段
  const run = await db.detectionRun.findUnique({
    where: { id: runId },
    select: {
      id: true,
      status: true,
      total_issues: true,
      extracted_text: true,
      detection_report: true,
      project_name: true,
    },
  });
  if (!run) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "检测记录不存在" },
      { status: 404 },
    );
  }
  if (run.status !== "completed") {
    return NextResponse.json(
      { error: "RUN_NOT_COMPLETED", message: "只能转换已完成的检测记录" },
      { status: 400 },
    );
  }
  if ((run.total_issues ?? 0) !== 0) {
    return NextResponse.json(
      {
        error: "RUN_HAS_ISSUES",
        message: `本份文档还有 ${run.total_issues} 个问题未修复, 请先让售前修完再转换`,
      },
      { status: 400 },
    );
  }
  const fullText = run.extracted_text ?? "";
  if (fullText.trim().length < 50) {
    return NextResponse.json(
      {
        error: "NO_SOURCE_TEXT",
        message: "本检测记录没存全文 (旧数据), 请重新检测后再转换",
      },
      { status: 400 },
    );
  }

  // project_name: 优先 run 列存的, 否则从 detection_report 抽
  const reportObj =
    run.detection_report &&
    typeof run.detection_report === "object" &&
    !Array.isArray(run.detection_report)
      ? (run.detection_report as Record<string, unknown>)
      : null;
  const projectName =
    run.project_name ??
    (typeof reportObj?.project_name === "string" ? reportObj.project_name : "(未知)");

  // 立即写一条 pending 记录 (run_id unique, upsert 覆盖旧的 — 重新转换语义)
  const userId = a.session.user.id;
  const conv = await db.requirementConversion.upsert({
    where: { run_id: runId },
    create: {
      run_id: runId,
      user_id: userId,
      prompt: BREAKDOWN_SYSTEM_PROMPT,
      status: "pending",
    },
    update: {
      user_id: userId,
      prompt: BREAKDOWN_SYSTEM_PROMPT,
      status: "pending",
      output: undefined,
      error_message: null,
      completed_at: null,
    },
  });

  // 调 LLM (active config)
  let llm;
  try {
    llm = await createLLMFromActiveConfig();
  } catch (e) {
    await db.requirementConversion.update({
      where: { id: conv.id },
      data: {
        status: "failed",
        error_message: `LLM_NOT_CONFIGURED: ${(e as Error).message}`,
        completed_at: new Date(),
      },
    });
    return NextResponse.json(
      { error: "LLM_NOT_CONFIGURED", message: (e as Error).message },
      { status: 500 },
    );
  }

  let breakdown;
  try {
    breakdown = await runRequirementsBreakdown(fullText, projectName, llm);
  } catch (e) {
    const msg = (e as Error).message;
    await db.requirementConversion.update({
      where: { id: conv.id },
      data: {
        status: "failed",
        error_message: msg.slice(0, 500),
        completed_at: new Date(),
      },
    });
    return NextResponse.json(
      { error: "LLM_FAILED", message: `LLM 调用失败: ${msg}` },
      { status: 500 },
    );
  }

  if (!breakdown) {
    await db.requirementConversion.update({
      where: { id: conv.id },
      data: {
        status: "failed",
        error_message: "LLM 返回为 null (校验失败 / JSON 不合规)",
        completed_at: new Date(),
      },
    });
    return NextResponse.json(
      {
        error: "LLM_FAILED",
        message: "LLM 返回内容不合规, 请重试或检查 LLM 配置",
      },
      { status: 500 },
    );
  }

  const completed = await db.requirementConversion.update({
    where: { id: conv.id },
    data: {
      status: "completed",
      output: breakdown as unknown as object,
      completed_at: new Date(),
    },
    select: { id: true, status: true, output: true, completed_at: true },
  });

  return NextResponse.json({
    ok: true,
    id: completed.id,
    status: completed.status,
    output: completed.output,
  });
}

export async function GET(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:conversions");
  if (!a.ok) return a.response;

  const url = new URL(req.url);
  const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
  const take = Math.min(
    50,
    Math.max(10, parseInt(url.searchParams.get("take") ?? "20", 10) || 20),
  );
  const skip = (page - 1) * take;

  const [items, total] = await Promise.all([
    db.requirementConversion.findMany({
      orderBy: { created_at: "desc" },
      skip,
      take,
      select: {
        id: true,
        run_id: true,
        status: true,
        created_at: true,
        completed_at: true,
        error_message: true,
        user: { select: { id: true, name: true, email: true } },
        run: {
          select: {
            project_name: true,
            file: { select: { filename: true } },
          },
        },
      },
    }),
    db.requirementConversion.count(),
  ]);

  return NextResponse.json({
    items: items.map((it) => ({
      id: it.id,
      run_id: it.run_id,
      status: it.status,
      project_name: it.run?.project_name ?? null,
      filename: it.run?.file?.filename ?? null,
      user: it.user,
      created_at: it.created_at.toISOString(),
      completed_at: it.completed_at?.toISOString() ?? null,
      error_message: it.error_message,
    })),
    page,
    take,
    total,
  });
}
