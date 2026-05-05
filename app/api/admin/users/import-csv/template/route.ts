/**
 * GET /api/admin/users/import-csv/template
 *
 * 提供一个 CSV 模板供管理员下载,带表头 + 一行示例。
 * 表头格式跟 import-csv POST 接受的列匹配 (email/name/role/daily_quota)。
 *
 * 返回 text/csv,Content-Disposition: attachment 强制浏览器下载。
 */

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";

const TEMPLATE = `email,name,role,daily_quota
zhangsan@example.com,张三,presales,20
lisi@example.com,李四,product,30
`;

export async function GET(): Promise<Response> {
  const a = await requirePermission("module:users");
  if (!a.ok) return a.response;

  // UTF-8 BOM 让 Excel 在 Windows 下正确识别中文 (否则会乱码)
  const bom = "﻿";
  return new NextResponse(bom + TEMPLATE, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="users-template.csv"',
      "Cache-Control": "no-store",
    },
  });
}
