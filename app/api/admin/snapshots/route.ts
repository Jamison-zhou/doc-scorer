/**
 * GET  /api/admin/snapshots  — 列表
 * POST /api/admin/snapshots  — 创建快照 (冻结当前 active LLMConfig + detector versions)
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import {
  buildSnapshotCreateData,
  buildSnapshotCreatedBody,
  buildSnapshotInvalidInputBody,
  buildSnapshotListBody,
  getSnapshotCreatedBy,
  isSnapshotNameTakenError,
  parseSnapshotCreateBody,
} from "./snapshotsRouteModel";

export async function GET(): Promise<Response> {
  const a = await requirePermission("module:snapshots");
  if (!a.ok) return a.response;
  const items = await db.snapshot.findMany({
    orderBy: { created_at: "desc" },
    take: 100,
    select: {
      id: true,
      name: true,
      note: true,
      is_auto: true,
      created_by: true,
      created_at: true,
      detector_versions: true,
    },
  });
  return NextResponse.json(buildSnapshotListBody(items));
}

export async function POST(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:snapshots");
  if (!a.ok) return a.response;
  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json(buildSnapshotInvalidInputBody(), { status: 400 });
  }
  const parsed = parseSnapshotCreateBody(body);
  if (!parsed.success) {
    return NextResponse.json(buildSnapshotInvalidInputBody(parsed.error.issues[0]?.message), { status: 400 });
  }

  const activeLlm = await db.lLMConfig.findFirst({
    where: { is_active: true },
    select: {
      name: true, provider: true, base_url: true, model: true,
      temperature: true, timeout_ms: true, retries: true,
    },
  });

  const createdBy = getSnapshotCreatedBy(a.session.user);

  try {
    const s = await db.snapshot.create({
      data: buildSnapshotCreateData(parsed.data, activeLlm ?? null, createdBy),
      select: { id: true, name: true },
    });
    return NextResponse.json(buildSnapshotCreatedBody(s), { status: 201 });
  } catch (e) {
    if (isSnapshotNameTakenError(e)) {
      return NextResponse.json({ error: "NAME_TAKEN", message: "快照名已存在" }, { status: 409 });
    }
    throw e;
  }
}
