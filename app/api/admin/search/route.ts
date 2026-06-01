import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import {
  buildAdminSearchResults,
  getAdminSearchQuery,
  SEARCH_PER_TYPE,
  type SearchResult,
} from "./searchRouteModel";

export type { SearchResult };

export async function GET(req: NextRequest): Promise<Response> {
  const auth = await requirePermission("module:overview");
  if (!auth.ok) return auth.response;

  const q = getAdminSearchQuery(req.nextUrl);
  if (!q) {
    return NextResponse.json({ results: [] });
  }

  const [users, files, runs, cases] = await Promise.all([
    db.user.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
        ],
      },
      select: { id: true, name: true, email: true, role: true },
      take: SEARCH_PER_TYPE,
      orderBy: { created_at: "desc" },
    }),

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
      take: SEARCH_PER_TYPE,
      orderBy: { uploaded_at: "desc" },
    }),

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
      take: SEARCH_PER_TYPE,
      orderBy: { started_at: "desc" },
    }),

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
      take: SEARCH_PER_TYPE,
      orderBy: { created_at: "desc" },
    }),
  ]);

  const results: SearchResult[] = buildAdminSearchResults({ users, files, runs, cases });

  return NextResponse.json({ results });
}
