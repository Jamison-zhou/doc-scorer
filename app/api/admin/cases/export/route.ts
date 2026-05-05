/**
 * GET /api/admin/cases/export — 导出案例 CSV (P5)
 * Query: 同 /api/admin/cases (outcome / industry / hasSolution / search)
 * 返 text/csv,无分页 (上限 5000 条)
 */

import { type NextRequest } from "next/server";
import { Prisma } from "@/lib/generated/prisma";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";

const MAX = 5000;

function csvEscape(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function GET(req: NextRequest): Promise<Response> {
  const a = await requirePermission("action:case_export");
  if (!a.ok) return a.response;

  const url = new URL(req.url);
  const where: Prisma.ProjectCaseWhereInput = {};
  const outcomes = url.searchParams.getAll("outcome");
  if (outcomes.length > 0) {
    where.outcome = { in: outcomes as Array<"draft" | "standard" | "custom" | "failed"> };
  }
  const industry = url.searchParams.get("industry");
  if (industry) where.industry_tag = { contains: industry, mode: "insensitive" };
  const hasSolution = url.searchParams.get("hasSolution");
  if (hasSolution === "true") where.solution_id = { not: null };
  if (hasSolution === "false") where.solution_id = null;
  const search = url.searchParams.get("search");
  if (search) {
    where.OR = [
      { title: { contains: search, mode: "insensitive" } },
      { client_name: { contains: search, mode: "insensitive" } },
      { industry_tag: { contains: search, mode: "insensitive" } },
    ];
  }

  const items = await db.projectCase.findMany({
    where,
    orderBy: { created_at: "desc" },
    take: MAX,
    select: {
      id: true,
      title: true,
      client_name: true,
      industry_tag: true,
      outcome: true,
      outcome_note: true,
      source: true,
      created_at: true,
      updated_at: true,
      solution_id: true,
      requirement_run_id: true,
      reviewer: { select: { name: true, email: true } },
    },
  });

  const headers = [
    "id", "title", "client_name", "industry_tag", "outcome", "outcome_note",
    "source", "created_at", "updated_at", "has_solution", "has_run", "reviewer",
  ];
  const lines = [headers.join(",")];
  for (const r of items) {
    lines.push([
      r.id, r.title, r.client_name, r.industry_tag, r.outcome, r.outcome_note,
      r.source, r.created_at.toISOString(), r.updated_at.toISOString(),
      r.solution_id ? "yes" : "no", r.requirement_run_id ? "yes" : "no",
      r.reviewer ? r.reviewer.name + (r.reviewer.email ? `<${r.reviewer.email}>` : "") : "",
    ].map(csvEscape).join(","));
  }
  // BOM 让 Excel 识别 UTF-8
  const csv = "﻿" + lines.join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="cases-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
