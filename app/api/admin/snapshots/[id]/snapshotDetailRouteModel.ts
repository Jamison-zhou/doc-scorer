import type { Prisma } from "@/lib/generated/prisma";

export interface SnapshotDetailRow {
  id: string;
  name: string;
  note: string | null;
  is_auto: boolean;
  created_by: string | null;
  created_at: Date;
  llm_config: unknown;
  detector_versions: unknown;
}

export function buildSnapshotDetailQuery(id: string) {
  return { where: { id } } satisfies Prisma.SnapshotFindUniqueArgs;
}

export function buildSnapshotDeleteArgs(id: string) {
  return { where: { id } } satisfies Prisma.SnapshotDeleteArgs;
}

export function buildSnapshotDetailNotFoundBody() {
  return { error: "NOT_FOUND" };
}

export function buildSnapshotDeletedBody() {
  return { ok: true };
}

export function buildSnapshotDetailBody(snapshot: SnapshotDetailRow) {
  return {
    id: snapshot.id,
    name: snapshot.name,
    note: snapshot.note,
    is_auto: snapshot.is_auto,
    created_by: snapshot.created_by,
    created_at: snapshot.created_at.toISOString(),
    llm_config: snapshot.llm_config,
    detector_versions: snapshot.detector_versions,
  };
}
