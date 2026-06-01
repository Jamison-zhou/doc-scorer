import type { SnapshotCreatePayload, SnapshotKindInput } from "./snapshotsPanelTypes";

export function formatSnapshotCreatedAt(createdAt: string): string {
  return createdAt.slice(0, 16).replace("T", " ");
}

export function getSnapshotKindLabel(snapshot: SnapshotKindInput): string {
  return snapshot.is_auto ? "自动" : "手动";
}

export function getSnapshotDotLabel(snapshot: SnapshotKindInput): string {
  return snapshot.is_auto ? "A" : "M";
}

export function getSnapshotVersionSummary(detectorVersions: Record<string, string>): string {
  return Object.entries(detectorVersions)
    .map(([key, value]) => `${key.split("_")[0]}=${value}`)
    .join("  ·  ")
    .slice(0, 80);
}

export function buildSnapshotDeleteMessage(snapshot: { name: string }): string {
  return `彻底删除快照「${snapshot.name}」?一旦删除无法恢复。`;
}

export function buildDefaultSnapshotName(now = new Date()): string {
  return `snap-${now.toISOString().slice(0, 16).replace(/[T:]/g, "-")}`;
}

export function buildSnapshotCreatePayload(name: string, note: string): SnapshotCreatePayload {
  const trimmedNote = note.trim();
  return {
    name: name.trim(),
    note: trimmedNote || undefined,
  };
}

export function getSnapshotErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "失败";
}
