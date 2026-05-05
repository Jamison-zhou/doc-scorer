// /api/admin/permissions has been removed. Permissions are now hardcoded in DEFAULT_PERMISSIONS.
import { NextResponse } from "next/server";
export async function GET() {
  return NextResponse.json({ error: "REMOVED", message: "权限矩阵 API 已删除，权限现在硬编码在 lib/platform/permissions.ts" }, { status: 410 });
}
export async function PATCH() {
  return NextResponse.json({ error: "REMOVED", message: "权限矩阵 API 已删除，权限现在硬编码在 lib/platform/permissions.ts" }, { status: 410 });
}
