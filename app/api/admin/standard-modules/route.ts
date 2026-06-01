import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import {
  buildStandardModulesListBody,
  buildStandardModulesListQuery,
  buildStandardModulesWhere,
} from "./standardModulesRouteModel";

export async function GET(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:standards");
  if (!a.ok) return a.response;

  const url = new URL(req.url);
  const activeParam = url.searchParams.get("active");
  const rows = await db.standardModule.findMany(
    buildStandardModulesListQuery(buildStandardModulesWhere(activeParam)),
  );

  return NextResponse.json(buildStandardModulesListBody(rows));
}
