/**
 * GET /api/admin/cases/export — 导出案例 CSV (P5)
 * Query: 同 /api/admin/cases (outcome / industry / hasSolution / search)
 * 返 text/csv,无分页 (上限 5000 条)
 */

import { type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import {
  CASE_EXPORT_MAX,
  buildCaseExportHeaders,
  buildCaseExportQueryInput,
  buildCaseExportWhere,
  buildCasesCsv,
} from "./caseExportRouteModel";

export async function GET(req: NextRequest): Promise<Response> {
  const a = await requirePermission("action:case_export");
  if (!a.ok) return a.response;

  const where = buildCaseExportWhere(buildCaseExportQueryInput(new URL(req.url)));

  const items = await db.projectCase.findMany({
    where,
    orderBy: { created_at: "desc" },
    take: CASE_EXPORT_MAX,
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

  const csv = buildCasesCsv(items);
  return new Response(csv, {
    headers: buildCaseExportHeaders(),
  });
}
