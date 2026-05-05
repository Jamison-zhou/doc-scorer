/**
 * GET /api/admin/search?q=<keyword>&limit=20
 *
 * Admin-only 全局搜索 API。跨 4 张表:
 *   - User: name OR email ILIKE %q% (limit 5)
 *   - UploadedFile: filename ILIKE %q% (limit 5)
 *   - DetectionRun: JOIN UploadedFile.filename + 时间 (limit 5)
 *   - ProjectCase: title OR client_name ILIKE %q% (limit 5)
 *
 * 响应:
 *   { results: SearchResult[] }
 *
 * 安全:requireAdmin 守卫,业务端用户无法访问。
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";

export interface SearchResult {
  type: "user" | "file" | "run" | "case";
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

const PER_TYPE = 5;

export async function GET(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:overview");
  if (!a.ok) return a.response;

  const { searchParams } = req.nextUrl;
  const q = (searchParams.get("q") ?? "").trim();

  if (!q || q.length < 1) {
    return NextResponse.json({ results: [] });
  }

  // 并发查 4 张表
  const [users, files, runs, cases] = await Promise.all([
    // 1. User
    db.user.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
        ],
      },
      select: { id: true, name: true, email: true, role: true },
      take: PER_TYPE,
      orderBy: { created_at: "desc" },
    }),

    // 2. UploadedFile
    db.uploadedFile.findMany({
      where: {
        filename: { contains: q, mode: "insensitive" },
        deleted_at: null,
      },
      select: {
        id: true,
        filename: true,
        uploaded_at: true,
        user: { select: { name: true } },
      },
      take: PER_TYPE,
      orderBy: { uploaded_at: "desc" },
    }),

    // 3. DetectionRun — 通过关联的 file.filename 搜
    db.detectionRun.findMany({
      where: {
        file: {
          filename: { contains: q, mode: "insensitive" },
        },
      },
      select: {
        id: true,
        status: true,
        completed_at: true,
        started_at: true,
        file: { select: { filename: true } },
        user: { select: { name: true } },
      },
      take: PER_TYPE,
      orderBy: { started_at: "desc" },
    }),

    // 4. ProjectCase
    db.projectCase.findMany({
      where: {
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { client_name: { contains: q, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        title: true,
        client_name: true,
        outcome: true,
        industry_tag: true,
      },
      take: PER_TYPE,
      orderBy: { created_at: "desc" },
    }),
  ]);

  const results: SearchResult[] = [
    ...users.map(
      (u): SearchResult => ({
        type: "user",
        id: u.id,
        title: u.name,
        subtitle: [u.email, roleLabel(u.role)].filter(Boolean).join(" · "),
        href: `/admin/users/${u.id}`,
      }),
    ),

    ...files.map(
      (f): SearchResult => ({
        type: "file",
        id: f.id,
        title: f.filename,
        subtitle: [f.user?.name, formatDate(f.uploaded_at)].filter(Boolean).join(" · "),
        href: `/admin/runlogs?file=${f.id}`,
      }),
    ),

    ...runs.map(
      (r): SearchResult => ({
        type: "run",
        id: r.id,
        title: r.file?.filename ?? r.id,
        subtitle: [r.user?.name, statusLabel(r.status), formatDate(r.completed_at ?? r.started_at)]
          .filter(Boolean)
          .join(" · "),
        href: `/admin/runlogs/${r.id}`,
      }),
    ),

    ...cases.map(
      (c): SearchResult => ({
        type: "case",
        id: c.id,
        title: c.title,
        subtitle: [c.client_name, c.industry_tag, outcomeLabel(c.outcome)].filter(Boolean).join(" · "),
        href: `/admin/cases/${c.id}`,
      }),
    ),
  ];

  return NextResponse.json({ results });
}

// ── helpers ──────────────────────────────────────────────────────────────────

function roleLabel(role: string): string {
  const map: Record<string, string> = {
    admin: "管理员",
    presales: "售前",
    product: "产品",
  };
  return map[role] ?? role;
}

function statusLabel(status: string): string {
  const map: Record<string, string> = {
    queued: "排队中",
    running: "运行中",
    completed: "已完成",
    failed: "失败",
  };
  return map[status] ?? status;
}

function outcomeLabel(outcome: string): string {
  const map: Record<string, string> = {
    draft: "待复盘",
    standard: "标准方案",
    custom: "定制方案",
    failed: "失败",
  };
  return map[outcome] ?? outcome;
}

function formatDate(d: Date | null | undefined): string {
  if (!d) return "";
  return d.toLocaleDateString("zh-CN", { month: "short", day: "numeric" });
}
