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
import * as model from "./importCsvTemplateRouteModel";

export async function GET(): Promise<Response> {
  const a = await requirePermission("module:users");
  if (!a.ok) return a.response;

  return new NextResponse(model.buildImportCsvTemplateBody(), {
    status: 200,
    headers: model.buildImportCsvTemplateHeaders(),
  });
}
