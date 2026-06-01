import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import {
  buildRosterBatchCreateData,
  buildRosterBatchSuccessBody,
  buildRosterCreateData,
  buildRosterInvalidJsonBody,
  buildRosterListBody,
  buildRosterListQuery,
  buildRosterSingleSuccessBody,
  parseRosterCreateBody,
} from "./rosterRouteModel";

export async function GET(): Promise<Response> {
  const a = await requirePermission("module:roster");
  if (!a.ok) return a.response;
  const items = await db.employeeRoster.findMany(buildRosterListQuery());
  return NextResponse.json(buildRosterListBody(items));
}

export async function POST(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:roster");
  if (!a.ok) return a.response;

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json(buildRosterInvalidJsonBody(), { status: 400 });
  }
  const parsed = parseRosterCreateBody(body);
  if (!parsed.ok) {
    return NextResponse.json(parsed.body, { status: parsed.status });
  }

  if (parsed.mode === "batch") {
    const rows = buildRosterBatchCreateData(parsed.rows);
    const created = await db.$transaction(
      rows.map((r) =>
        db.employeeRoster.create({
          data: r,
          select: { id: true },
        }),
      ),
    );
    return NextResponse.json(buildRosterBatchSuccessBody(created.length), { status: 201 });
  }

  const c = await db.employeeRoster.create({
    data: buildRosterCreateData(parsed.data),
    select: { id: true },
  });
  return NextResponse.json(buildRosterSingleSuccessBody(c.id), { status: 201 });
}
