/**
 * GET  /api/admin/cases — 列表(分页 + 筛选 + 关键字搜)
 * POST /api/admin/cases — 手动新建 case
 *
 * 鉴权:requireAdmin。
 *
 * GET query:
 *   outcome=draft&outcome=standard      多值,数组语义为"或"
 *   hasSolution=true|false              是否已挂方案
 *   standardModuleId=<id>              按标准模块过滤
 *   search=关键字                        匹配 title / client_name / requirement_theme
 *   page=1 pageSize=20
 *
 * POST body (caseCreateSchema):
 *   { title*, requirement_run_id?, manual_requirement?, client_name?, industry_tag?, solution_text? }
 *   - 必须提供 requirement_run_id 或 manual_requirement 之一
 *   - solution_text 提供则同时建一个 source=manual 的 Solution 并 attach
 *   - source 自动 = "manual" (区别于 lint 通过的 auto)
 *
 * 错误:
 *   400 INVALID_INPUT (zod)
 *   404 RUN_NOT_FOUND (requirement_run_id 不存在)
 *   409 RUN_ALREADY_LINKED (该 run 已被其他 case 占用)
 *   401/403 (helper)
 */

import { NextResponse, type NextRequest } from "next/server";
import { Prisma } from "@/lib/generated/prisma";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import {
  caseCreateSchema,
  caseListQuerySchema,
} from "@/lib/domain/cases/schemas";

export async function GET(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:cases");
  if (!a.ok) return a.response;

  const url = new URL(req.url);
  const raw = {
    outcome: url.searchParams.getAll("outcome"),
    hasSolution: url.searchParams.get("hasSolution") ?? undefined,
    search: url.searchParams.get("search") ?? undefined,
    showArchived: url.searchParams.get("showArchived") ?? undefined,
    standardModuleId: url.searchParams.get("standardModuleId") ?? undefined,
    page: url.searchParams.get("page") ?? undefined,
    pageSize: url.searchParams.get("pageSize") ?? undefined,
  };
  // outcome 数组为空时去掉(zod default 不会触发)
  const cleaned = {
    ...raw,
    outcome: raw.outcome.length > 0 ? raw.outcome : undefined,
  };
  const parsed = caseListQuerySchema.safeParse(cleaned);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message ?? "validation failed" },
      { status: 400 },
    );
  }
  const q = parsed.data;

  const where: Prisma.ProjectCaseWhereInput = {};
  if (q.outcome && q.outcome.length > 0) {
    where.outcome = { in: q.outcome };
  }
  if (q.hasSolution === "true") {
    where.solution_id = { not: null };
  } else if (q.hasSolution === "false") {
    where.solution_id = null;
  }
  if (q.standardModuleId) {
    where.standard_module_id = q.standardModuleId;
  }
  if (q.search) {
    where.OR = [
      { title: { contains: q.search, mode: "insensitive" } },
      { client_name: { contains: q.search, mode: "insensitive" } },
      { requirement_theme: { contains: q.search, mode: "insensitive" } },
    ];
  }
  // 默认隐藏归档 (archived_at IS NULL), showArchived=true 则全部显示
  if (q.showArchived !== "true") {
    where.archived_at = null;
  }

  const [total, archivedTotal, items] = await Promise.all([
    db.projectCase.count({ where }),
    q.showArchived !== "true"
      ? db.projectCase.count({ where: { ...where, archived_at: { not: null } } })
      : Promise.resolve(0),
    db.projectCase.findMany({
      where,
      orderBy: { created_at: "desc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      select: {
        id: true,
        title: true,
        client_name: true,
        industry_tag: true,
        outcome: true,
        source: true,
        created_at: true,
        updated_at: true,
        last_accessed_at: true,
        archived_at: true,
        solution_id: true,
        requirement_run_id: true,
        reviewer: { select: { id: true, name: true, email: true } },
        owner: { select: { id: true, name: true, email: true } },
        standard_module: { select: { id: true, name: true } },
      },
    }),
  ]);

  return NextResponse.json({
    items,
    page: q.page,
    pageSize: q.pageSize,
    total,
    archivedTotal,
  });
}

export async function POST(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:cases");
  if (!a.ok) return a.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_INPUT", message: "body must be JSON" }, { status: 400 });
  }
  const parsed = caseCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message ?? "validation failed" },
      { status: 400 },
    );
  }
  const input = parsed.data;

  // 校验 requirement_run_id 存在 + 未被占用
  if (input.requirement_run_id) {
    const run = await db.detectionRun.findUnique({
      where: { id: input.requirement_run_id },
      select: { id: true, cases: { take: 1, orderBy: { requirement_seq: "asc" as const }, select: { id: true } } },
    });
    if (!run) {
      return NextResponse.json({ error: "RUN_NOT_FOUND" }, { status: 404 });
    }
    const linkedCase = run.cases[0] ?? null;
    if (linkedCase) {
      return NextResponse.json(
        { error: "RUN_ALREADY_LINKED", message: `该 run 已绑定 case ${linkedCase.id}` },
        { status: 409 },
      );
    }
  }

  // 事务:同时建 Solution(可选) + ProjectCase + 关联
  const result = await db.$transaction(async (tx) => {
    let solutionId: string | undefined;
    if (input.solution_text) {
      const s = await tx.solution.create({
        data: {
          user_id: a.session.user.id,
          title: `${input.title} · 方案`,
          body: input.solution_text,
          source: "manual",
        },
        select: { id: true },
      });
      solutionId = s.id;
    }
    const c = await tx.projectCase.create({
      data: {
        title: input.title,
        requirement_run_id: input.requirement_run_id,
        manual_requirement: input.manual_requirement,
        client_name: input.client_name,
        industry_tag: input.industry_tag,
        solution_id: solutionId,
        source: "manual",
        outcome: "draft",
      },
      select: { id: true },
    });
    return c;
  });

  return NextResponse.json({ id: result.id }, { status: 201 });
}

