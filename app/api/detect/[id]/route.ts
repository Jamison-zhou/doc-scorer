/**
 * app/api/detect/[id]/route.ts — GET /api/detect/{id} (P3 Task 13, plan §Task 15)
 * ===============================================================================
 *
 * 角色定位
 * --------
 * 客户端轮询 detection 状态 + 拉取报告的入口。POST /api/detect 后客户端拿到 runId,
 * 然后周期性 GET /api/detect/{runId} 直到 status="completed"|"failed"。
 *
 * 主流程
 * ------
 *   1. session 校验(middleware 已拦,handler 兜底 401)
 *   2. prisma.detectionRun.findUnique(include file → 拿 filename 给前端展示)
 *   3. 不存在 → 404
 *   4. 权限检查:run.user_id !== session.user.id 且 role !== "admin" → 403
 *      (admin 可看任何 run,方便客服 / 排查问题;普通用户严格隔离自己的 run)
 *   5. 按状态返回:
 *      - queued:   { runId, status, filename }
 *      - running:  { runId, status, filename, started_at }
 *      - completed:{ runId, status, filename, started_at, completed_at,
 *                    severity, total_issues, llm_calls, report,
 *                    total_tokens_input, total_tokens_output }
 *      - failed:   { runId, status, filename, completed_at, error_message }
 *
 * 报告返回策略
 * ------------
 * 选 **完整 report 内联返回**(plan §Task 15 蓝图一致),而不是 "状态轮询不带
 * report,完成后再调 download"。理由:
 * 1. 简单 — 客户端不必区分 status 路径,polling 拿到 completed 自带数据可直接渲染。
 * 2. Task 14 download(plan §Task 16)是 **JSON 文件下载**(content-disposition
 *    attachment),用途不同 — 给用户保存到本地 / 离线看,不是给 React UI 渲染用的。
 * 3. 大 report(扬子石化 365 issues / 57KB)依然在 Next.js 默认 4MB body 限内,
 *    且只在 status==="completed" 第一次轮询返回一次,之后客户端就不轮询了。
 * 如果未来出现真的超大 report(>1MB)再分页 / 拆 download。
 *
 * Cache-Control
 * -------------
 * `no-store`:status 会变(queued → running → completed),且涉及私人数据,
 * 任何中间层(浏览器 / CDN / Service Worker)都不应缓存。
 *
 * 错误响应 schema
 * ---------------
 * 沿用 POST /api/detect 的 `{ error: "<CODE>", message?: "<human>" }` 格式:
 *   401 UNAUTHORIZED
 *   403 FORBIDDEN
 *   404 NOT_FOUND
 *
 * 测试
 * ----
 * 见 tests/integration/p3_detect_get.test.ts:
 * vi.mock auth + db,直接 import GET handler 调,Web Fetch API Request 构造。
 *
 * 遗留(后续 task)
 * ----------------
 * - Task 14:同路径 + /download 子路由,JSON 附件下载
 * - Task 15:POST /api/detect/{id}/feedback 误报反馈
 * - 同路径 DELETE handler(plan §Task 15 Step 1 末尾蓝图):暂未实现 — Task 13
 *   只覆盖 GET,DELETE 安排在后续 Phase D admin runlogs 一起做更合理(那里
 *   会复用同一权限模型 + admin runlog 联动删除)。
 */

import { NextResponse } from "next/server";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_req: Request, ctx: RouteContext): Promise<Response> {
  // 1. session 兜底校验
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "未登录" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { id } = await ctx.params;

  // 2. 查 run(include file 拿 filename 给前端展示)
  const run = await db.detectionRun.findUnique({
    where: { id },
    include: { file: true },
  });

  // 3. 不存在
  if (!run) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "记录不存在" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  // 4. 权限检查:owner 或 admin
  const isOwner = run.user_id === session.user.id;
  const isAdmin = session.user.role === "admin";
  if (!isOwner && !isAdmin) {
    return NextResponse.json(
      { error: "FORBIDDEN", message: "无权访问该记录" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  // 5. 按状态构造响应
  const filename = run.file.filename;

  // 公共头部字段(每个状态都返回)
  const base = {
    runId: run.id,
    status: run.status,
    filename,
  };

  let body: Record<string, unknown>;
  switch (run.status) {
    case "queued":
      body = { ...base, stage: run.stage ?? null };
      break;
    case "running":
      body = {
        ...base,
        started_at: run.started_at?.toISOString() ?? null,
        stage: run.stage ?? null,
      };
      break;
    case "completed":
      body = {
        ...base,
        started_at: run.started_at?.toISOString() ?? null,
        completed_at: run.completed_at?.toISOString() ?? null,
        total_issues: run.total_issues ?? 0,
        severity: {
          high: run.high_count ?? 0,
          mid: run.mid_count ?? 0,
          low: run.low_count ?? 0,
        },
        llm_calls: run.llm_calls ?? 0,
        total_tokens_input: run.total_tokens_input ?? 0,
        total_tokens_output: run.total_tokens_output ?? 0,
        // detection_report 是 Prisma Json 列(自动反序列化为对象/数组),直接返回
        report: run.detection_report,
      };
      break;
    case "failed":
      body = {
        ...base,
        completed_at: run.completed_at?.toISOString() ?? null,
        error_message: run.error_message ?? "(no error message)",
      };
      break;
    default:
      // 防御:未来扩 enum 时不漏
      body = base;
  }

  return NextResponse.json(body, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}

/* ============================================================
 * DELETE /api/detect/{id} —— 业务端软删除
 *
 * 设 file.deleted_at = now() (DetectionRun 自身无 deleted_at 字段,通过 file 关联)。
 * 业务端的 history loader 应过滤 file.deleted_at = null。
 * Admin 仍能在 /admin/runlogs 看到所有 run (包括用户删除的)。
 *
 * 权限:owner only (admin 不在业务端删别人的 run,要删走 admin 工具)。
 * ============================================================ */
export async function DELETE(_req: Request, ctx: RouteContext): Promise<Response> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "UNAUTHORIZED", message: "未登录" }, { status: 401 });
  }
  const { id } = await ctx.params;

  const run = await db.detectionRun.findUnique({
    where: { id },
    select: { user_id: true, file_id: true },
  });
  if (!run) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  if (run.user_id !== session.user.id) {
    // admin 在业务端不允许删别人的 run (要走 admin 工具)
    return NextResponse.json({ error: "FORBIDDEN", message: "无权删除该记录" }, { status: 403 });
  }

  await db.uploadedFile.update({
    where: { id: run.file_id },
    data: { deleted_at: new Date() },
  });

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
