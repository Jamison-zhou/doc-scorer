/**
 * POST /api/admin/users/import-csv — 批量导入用户 (multipart)
 *
 * 流程:
 *   1. requireAdmin
 *   2. multipart/form-data 接收单个 file 字段 (.csv)
 *   3. 文本解析 → parseUserCsv → { rows, errors }
 *   4. 逐行 upsert by email:
 *      - 已存在:更新 name/role/daily_quota,保留 password_hash + is_active
 *      - 不存在:create,生成强随机临时密码 (admin 后续通过 reset-password 给用户)
 *   5. 返回 { created, updated, skipped, errors[] }
 *      - errors 包含 csvParser 行级错误 + DB 操作失败行
 *
 * 不返回 created 行的 initial_password
 *   - 批量场景一对一明文密码不实际 → 用户激活路径走 reset-password
 *   - 后续可加 CSV 下载入口 (email,initial_password)
 */

import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { requirePermission } from "@/lib/platform/permissions";
import { BCRYPT_ROUNDS } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { parseUserCsv, type CsvUserRow, type CsvLineError } from "@/lib/platform/csvParser";

interface ImportResult {
  created: number;
  updated: number;
  skipped: number;
  errors: CsvLineError[];
}

export async function POST(req: NextRequest): Promise<Response> {
  const a = await requirePermission("action:user_create");
  if (!a.ok) return a.response;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "INVALID_INPUT", message: "请使用 multipart/form-data" }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "INVALID_INPUT", message: "缺少 file 字段" }, { status: 400 });
  }

  const text = await file.text();
  const { rows, errors: parseErrors } = parseUserCsv(text);

  const MAX_CSV_ROWS = 500;
  if (rows.length > MAX_CSV_ROWS) {
    return NextResponse.json(
      { error: "TOO_MANY_ROWS", message: `CSV 最多支持 ${MAX_CSV_ROWS} 行` },
      { status: 400 }
    );
  }

  const result: ImportResult = {
    created: 0,
    updated: 0,
    skipped: 0,
    errors: [...parseErrors],
  };

  // 串行 upsert:M0 数据量低 (< 200 行),并发不必要
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    try {
      const wasNew = await upsertOne(row);
      if (wasNew) result.created++;
      else result.updated++;
    } catch (e) {
      result.skipped++;
      // 行号尽力还原:csv parser 已把 parseErrors 收走,rows[i] 对应原 csv
      // 中第 i+2 行后的下一个有效行,精确定位需要 parser 回传 origLine。
      // M0 简化:报告 row.email 让 admin 自查。
      result.errors.push({
        line: -1,
        message: `db error on email "${row.email}": ${e instanceof Error ? e.message : "unknown"}`,
      });
    }
  }

  return NextResponse.json(result);
}

/** create 或 update by email。返回 true 表示新建,false 表示更新现有。 */
async function upsertOne(row: CsvUserRow): Promise<boolean> {
  const existing = await db.user.findUnique({ where: { email: row.email }, select: { id: true } });
  if (existing) {
    await db.user.update({
      where: { id: existing.id },
      data: {
        name: row.name,
        role: row.role,
        ...(row.daily_quota !== undefined && { daily_quota: row.daily_quota }),
      },
    });
    return false;
  }
  const tempPassword = randomPassword();
  const password_hash = await bcrypt.hash(tempPassword, BCRYPT_ROUNDS);
  await db.user.create({
    data: {
      email: row.email,
      name: row.name,
      role: row.role,
      daily_quota: row.daily_quota ?? 100,
      password_hash,
      password_must_change: true,
      is_active: true,
    },
  });
  return true;
}

function randomPassword(): string {
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%^&*";
  const bytes = randomBytes(16);
  return Array.from(bytes).map(b => chars[b % chars.length]).join("");
}
