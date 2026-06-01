import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import {
  caseCreateSchema,
  caseListQuerySchema,
} from "@/lib/domain/cases/schemas";
import {
  buildArchivedCaseWhere,
  buildCaseListPagination,
  buildCaseListQueryInput,
  buildCaseListResponse,
  buildCaseListWhere,
  buildManualCaseCreateData,
  buildManualSolutionCreateData,
  getCaseCreateRunBlocker,
  shouldCountArchivedCases,
} from "./casesRouteModel";

export async function GET(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:cases");
  if (!a.ok) return a.response;

  const parsed = caseListQuerySchema.safeParse(buildCaseListQueryInput(new URL(req.url)));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message ?? "validation failed" },
      { status: 400 },
    );
  }

  const q = parsed.data;
  const where = buildCaseListWhere(q);
  const pagination = buildCaseListPagination(q);

  const [total, archivedTotal, items] = await Promise.all([
    db.projectCase.count({ where }),
    shouldCountArchivedCases(q)
      ? db.projectCase.count({ where: buildArchivedCaseWhere(where) })
      : Promise.resolve(0),
    db.projectCase.findMany({
      where,
      orderBy: { created_at: "desc" },
      skip: pagination.skip,
      take: pagination.take,
      select: {
        id: true,
        title: true,
        client_name: true,
        industry_tag: true,
        outcome: true,
        source: true,
        created_at: true,
        updated_at: true,
        last_accessed_at: true,
        archived_at: true,
        solution_id: true,
        requirement_run_id: true,
        reviewer: { select: { id: true, name: true, email: true } },
        owner: { select: { id: true, name: true, email: true } },
        standard_module: { select: { id: true, name: true } },
      },
    }),
  ]);

  return NextResponse.json(buildCaseListResponse({ items, query: q, total, archivedTotal }));
}

export async function POST(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:cases");
  if (!a.ok) return a.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_INPUT", message: "body must be JSON" }, { status: 400 });
  }

  const parsed = caseCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message ?? "validation failed" },
      { status: 400 },
    );
  }

  const input = parsed.data;

  if (input.requirement_run_id) {
    const run = await db.detectionRun.findUnique({
      where: { id: input.requirement_run_id },
      select: { id: true, cases: { take: 1, orderBy: { requirement_seq: "asc" as const }, select: { id: true } } },
    });
    const blocker = getCaseCreateRunBlocker(run);
    if (blocker) return NextResponse.json(blocker.body, { status: blocker.status });
  }

  const result = await db.$transaction(async (tx) => {
    let solutionId: string | undefined;
    const solutionData = buildManualSolutionCreateData(input, a.session.user.id);
    if (solutionData) {
      const s = await tx.solution.create({
        data: solutionData,
        select: { id: true },
      });
      solutionId = s.id;
    }

    const c = await tx.projectCase.create({
      data: buildManualCaseCreateData(input, solutionId),
      select: { id: true },
    });
    return c;
  });

  return NextResponse.json({ id: result.id }, { status: 201 });
}
