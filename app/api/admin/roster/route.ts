/**
 * GET  /api/admin/roster   — 列表
 * POST /api/admin/roster   — 新增 (单条 / 批量 CSV)
 *
 * EmployeeRoster 是注册前预录的"部门 + 姓名"清单, 售前注册时校验匹配。
 * P5 补 admin 维护 UI 入口。
 */

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";

export async function GET(): Promise<Response> {
  const a = await requirePermission("module:roster");
  if (!a.ok) return a.response;
  const items = await db.employeeRoster.findMany({
    orderBy: [{ department: "asc" }, { name: "asc" }],
    select: {
      id: true,
      department: true,
      name: true,
      is_active: true,
      created_at: true,
      user: { select: { id: true, email: true, name: true, last_login_at: true } },
    },
  });
  return NextResponse.json({ items });
}

const createSchema = z.object({
  department: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(40),
});
const batchSchema = z.object({
  rows: z.array(createSchema).min(1).max(500),
});

export async function POST(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:roster");
  if (!a.ok) return a.response;

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "INVALID_INPUT", message: "body must be JSON" }, { status: 400 });
  }
  // 单条 or 批量自动判断
  const isBatch = body && typeof body === "object" && "rows" in body;
  if (isBatch) {
    const parsed = batchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "INVALID_INPUT", message: parsed.error.issues[0]?.message }, { status: 400 });
    }
    const created = await db.$transaction(
      parsed.data.rows.map((r) =>
        db.employeeRoster.create({
          data: { department: r.department, name: r.name, is_active: true },
          select: { id: true },
        }),
      ),
    );
    return NextResponse.json({ ok: true, created: created.length }, { status: 201 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", message: parsed.error.issues[0]?.message }, { status: 400 });
  }
  const c = await db.employeeRoster.create({
    data: { department: parsed.data.department, name: parsed.data.name, is_active: true },
    select: { id: true },
  });
  return NextResponse.json({ ok: true, id: c.id }, { status: 201 });
}
