/**
 * app/api/detect/[id]/download/route.ts — GET /api/detect/{id}/download (P3 Task 14, plan §Task 16)
 * ================================================================================================
 *
 * 角色定位
 * --------
 * 已完成 detection 的 **JSON 文件下载** — 浏览器触发 Save As 对话框,用户拿到本地
 * 文件后可以离线翻阅 / 归档 / 二次比对。Task 13 (GET /api/detect/{id}) 是给
 * React UI 轮询 + 内联渲染用,本接口是给"我要把报告存下来"场景用。
 *
 * 主流程
 * ------
 *   1. session 校验(handler 兜底 401)
 *   2. prisma.detectionRun.findUnique(include file → 拿 filename / 用于命名)
 *   3. 不存在 → 404 NOT_FOUND
 *   4. 权限:owner 或 admin,否则 403 FORBIDDEN
 *   5. status 必须 = "completed",其他 status → 409 REPORT_NOT_READY + 当前 status
 *      (区别于 Task 13 接受任何 status — 下载只服务"已成型"的报告)
 *   6. 200:body = JSON.stringify(detection_report, null, 2),
 *      headers:
 *        - Content-Type: application/json; charset=utf-8
 *        - Content-Disposition: attachment; filename="report-{runId}-{YYYY-MM-DD}.json"
 *        - Cache-Control: no-store
 *
 * filename 命名决策
 * -----------------
 * 选 `report-{runId}-{YYYY-MM-DD}.json`(纯 ASCII + 短日期),理由:
 * 1. **稳定** — runId 唯一,日期来自 completed_at(没有就 today),不会撞名。
 * 2. **不需 sanitize** — 不引入 file.filename(可能含中文 / 空格 / 特殊符号,
 *    HTTP filename 头处理麻烦,要 RFC 5987 `filename*=UTF-8''...` 搞两次编码)。
 * 3. **可识别** — 日期帮用户区分同一个 docx 多次运行的报告。
 * 如果以后产品要求带原 docx 文件名,再换成 `filename*=UTF-8''...` 编码方案。
 *
 * 流式 vs 全量
 * ------------
 * 全量。扬子石化 2025-12 报告 ~57KB(完整 365 issues),Next.js 默认 4MB body 限内,
 * 不需要 ReadableStream。pretty print(2-space)友好,体积 +30% 也不到 100KB。
 *
 * 错误响应 schema
 * ---------------
 * 沿用 Task 13 / POST /api/detect 风格 `{ error: "<CODE>", message?, ... }`:
 *   401 UNAUTHORIZED
 *   403 FORBIDDEN
 *   404 NOT_FOUND
 *   409 REPORT_NOT_READY  + { status }(让前端可显示"还在跑,稍后再试")
 *
 * 测试
 * ----
 * 见 tests/integration/p3_detect_download.test.ts:vi.mock auth + db,直接调
 * GET handler。覆盖 happy + 4xx 全套 + admin 跨用户。
 */

import { NextResponse } from "next/server";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** 取 YYYY-MM-DD(UTC,稳定不依赖时区) */
function ymd(date: Date | null | undefined): string {
  const d = date ?? new Date();
  return d.toISOString().slice(0, 10);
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

  // 2. 查 run(include file → 拿原 filename 做候选;实际 filename 头用 runId)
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

  // 5. status 必须 completed
  if (run.status !== "completed") {
    return NextResponse.json(
      {
        error: "REPORT_NOT_READY",
        message: "报告尚未生成完成",
        status: run.status,
      },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  // 6. 输出 JSON 附件
  // detection_report 是 Prisma Json 列(自动反序列化为对象/数组),JSON.stringify
  // 二次序列化用 2-space pretty print 方便用户翻阅
  const body = JSON.stringify(run.detection_report ?? {}, null, 2);

  const filename = `report-${run.id}-${ymd(run.completed_at)}.json`;

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
