import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import {
  buildPatternCandidatesListBody,
  buildPatternCandidatesListQuery,
  buildPatternCandidatesWhere,
} from "./patternCandidatesRouteModel";

export async function GET(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:standards");
  if (!a.ok) return a.response;

  const url = new URL(req.url);
  const statusParam = url.searchParams.get("status");

  const rows = await db.patternCandidate.findMany(
    buildPatternCandidatesListQuery(buildPatternCandidatesWhere(statusParam)),
  );

  return NextResponse.json(buildPatternCandidatesListBody(rows));
}
