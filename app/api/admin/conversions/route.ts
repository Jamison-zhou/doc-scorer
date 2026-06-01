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
import {
  getConversionProjectName,
  getConversionRunBlocker,
  getConversionSourceText,
  parseConversionListParams,
  readConversionRunId,
  toConversionListItem,
} from "./conversionsRouteModel";

export async function POST(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:conversions");
  if (!a.ok) return a.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "BAD_REQUEST", message: "请求体不是合法 JSON" },
      { status: 400 },
    );
  }
  const runId = readConversionRunId(body);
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
  const blocker = getConversionRunBlocker(run);
  if (blocker) {
    return NextResponse.json(blocker.body, { status: blocker.status });
  }
  const fullText = getConversionSourceText(run);

  const projectName = getConversionProjectName(run);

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

  const { page, take, skip } = parseConversionListParams(new URL(req.url));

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
    items: items.map(toConversionListItem),
    page,
    take,
    total,
  });
}
