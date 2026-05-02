/**
 * app/api/detect/[id]/feedback/route.ts — POST /api/detect/{id}/feedback (P3 Task 15, plan §Task 17)
 * ===================================================================================================
 *
 * 角色定位
 * --------
 * 用户复核 detection 报告时,把某个 issue 标"误报"(或撤销误报标记)。每用户对每
 * issue 只持有一行反馈(unique [run_id, issue_id, user_id]),后续训练 / 校准统计
 * 用 IssueFeedback 表(P4 admin 模块或离线脚本读)。
 *
 * 主流程
 * ------
 *   1. session 校验(middleware 已拦,handler 兜底 401)
 *   2. parse body + zod 校验({ issue_id, is_false_positive, note? })
 *      - parse 错 → 400 INVALID_BODY + zod 错误明细
 *      - JSON 本身解析失败也归 400 INVALID_BODY
 *   3. prisma.detectionRun.findUnique(include file → 同 GET 一致风格)
 *   4. 不存在 → 404 NOT_FOUND
 *   5. 权限:owner 或 admin,否则 403 FORBIDDEN
 *      (admin 可代用户标——客服/售后场景;但 user_id 仍记 admin 自己的 id,
 *       后续 admin 误报记录可识别为"由 admin 操作")
 *   6. status 必须 = "completed",其他 → 409 REPORT_NOT_READY + { status }
 *      (跑中 / 失败的 run 没有 report 可标 issue,直接拒)
 *   7. 校验 issue_id **真实存在**于 detection_report 内的 global_warnings 或某个
 *      requirement_groups[*].issues — 不存在 → 400 INVALID_ISSUE_ID
 *      (防御客户端伪造或老 report 重复使用旧 issue_id)
 *   8. upsert IssueFeedback(unique key: run_id_issue_id_user_id):
 *      - 同一用户同 issue 重复点 → update is_false_positive / note
 *      - 撤销误报(is_false_positive=false)走同样 upsert,不另开 DELETE 接口
 *   9. 返回 200 + { feedbackId, isFalsePositive, createdAt }
 *
 * 错误响应 schema
 * ---------------
 * 沿用 Task 12/13/14 风格 `{ error: "<CODE>", message?, ...extra }`:
 *   400 INVALID_BODY      + zod errors / parse error
 *   400 INVALID_ISSUE_ID  + { issue_id }
 *   401 UNAUTHORIZED
 *   403 FORBIDDEN
 *   404 NOT_FOUND
 *   409 REPORT_NOT_READY  + { status }
 *
 * 设计要点
 * --------
 * - **issue_id 验证策略**:遍历 detection_report 找(O(N) 一次,扬子石化 365 issues
 *   也只跑 ~365 次字符串比较)。完全信任客户端会让 IssueFeedback 表写入随机字符串,
 *   后续聚合统计无意义。
 * - **upsert vs create+update 分支**:upsert 更简洁且原子 — Prisma 内部走单
 *   `INSERT ... ON CONFLICT (...) DO UPDATE` SQL,没竞态。
 * - **不另开 DELETE**:撤销误报标记直接 upsert is_false_positive=false。表里的行
 *   是"用户对此 issue 的当前判断"而非"误报记录簿",false 行同样有意义(说明用户
 *   主动确认这不是误报)。
 *
 * 测试
 * ----
 * 见 tests/integration/p3_feedback_post.test.ts:vi.mock auth + db,直接 import
 * POST handler 调,Web Fetch API Request + JSON body 构造请求。
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const FeedbackBody = z.object({
  issue_id: z.string().min(1, "issue_id 不能为空"),
  is_false_positive: z.boolean(),
  note: z.string().max(500, "note 最长 500 字").optional(),
});

/** 在 detection_report 里找 issue_id 是否存在(global_warnings + requirement_groups[*].issues) */
function issueExistsInReport(report: unknown, issueId: string): boolean {
  if (!report || typeof report !== "object") return false;
  const r = report as {
    global_warnings?: Array<{ id?: unknown }>;
    requirement_groups?: Array<{ issues?: Array<{ id?: unknown }> }>;
  };

  if (Array.isArray(r.global_warnings)) {
    for (const i of r.global_warnings) {
      if (i && typeof i === "object" && i.id === issueId) return true;
    }
  }
  if (Array.isArray(r.requirement_groups)) {
    for (const g of r.requirement_groups) {
      if (g && Array.isArray(g.issues)) {
        for (const i of g.issues) {
          if (i && typeof i === "object" && i.id === issueId) return true;
        }
      }
    }
  }
  return false;
}

export async function POST(req: Request, ctx: RouteContext): Promise<Response> {
  // 1. session 兜底校验
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "未登录" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { id } = await ctx.params;

  // 2. parse body + zod 校验
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json(
      { error: "INVALID_BODY", message: "请求体不是合法 JSON" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  const parsed = FeedbackBody.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "INVALID_BODY",
        message: "请求体校验失败",
        details: parsed.error.flatten(),
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  const { issue_id, is_false_positive, note } = parsed.data;

  // 3. 查 run
  const run = await db.detectionRun.findUnique({
    where: { id },
    include: { file: true },
  });

  // 4. 不存在
  if (!run) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "记录不存在" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  // 5. 权限检查:owner 或 admin
  const isOwner = run.user_id === session.user.id;
  const isAdmin = session.user.role === "admin";
  if (!isOwner && !isAdmin) {
    return NextResponse.json(
      { error: "FORBIDDEN", message: "无权访问该记录" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  // 6. status 必须 completed
  if (run.status !== "completed") {
    return NextResponse.json(
      {
        error: "REPORT_NOT_READY",
        message: "报告尚未生成完成,无法标记反馈",
        status: run.status,
      },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  // 7. 验证 issue_id 存在于 report
  if (!issueExistsInReport(run.detection_report, issue_id)) {
    return NextResponse.json(
      {
        error: "INVALID_ISSUE_ID",
        message: "issue_id 不存在于该报告",
        issue_id,
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  // 8. upsert IssueFeedback
  const fb = await db.issueFeedback.upsert({
    where: {
      run_id_issue_id_user_id: {
        run_id: id,
        issue_id,
        user_id: session.user.id,
      },
    },
    update: {
      is_false_positive,
      note: note ?? null,
    },
    create: {
      run_id: id,
      issue_id,
      user_id: session.user.id,
      is_false_positive,
      note: note ?? null,
    },
  });

  // 9. 返回
  return NextResponse.json(
    {
      feedbackId: fb.id,
      isFalsePositive: fb.is_false_positive,
      createdAt: fb.created_at.toISOString(),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
