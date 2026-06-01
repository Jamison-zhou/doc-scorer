import { z } from "zod";

export const CURRENT_DETECTOR_VERSIONS = {
  d0_holistic: "v1.0",
  d1_numeric_consistency: "v1.0",
  extractor: "v1.0",
  rewriter: "v1.0",
  requirements_breakdown: "v1.0",
};

export const snapshotCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  note: z.string().trim().max(500).optional(),
});

export type SnapshotCreateInput = z.infer<typeof snapshotCreateSchema>;

export function parseSnapshotCreateBody(body: unknown) {
  return snapshotCreateSchema.safeParse(body);
}

export function buildSnapshotInvalidInputBody(message?: string) {
  return {
    error: "INVALID_INPUT",
    ...(message ? { message } : {}),
  };
}

export function buildSnapshotListBody<TItem>(items: TItem[]) {
  return { items };
}

export function buildSnapshotCreatedBody(snapshot: { id: string }) {
  return { ok: true, id: snapshot.id };
}

export function getSnapshotCreatedBy(user: { email?: string | null; name?: string | null }): string {
  return user.email ?? user.name ?? "admin";
}

export function buildSnapshotCreateData(
  input: SnapshotCreateInput,
  activeLlm: object | null,
  createdBy: string,
) {
  return {
    name: input.name,
    note: input.note,
    dictionaries: {},
    llm_config: activeLlm ?? {},
    detector_versions: CURRENT_DETECTOR_VERSIONS,
    is_auto: false,
    created_by: createdBy,
  };
}

export function isSnapshotNameTakenError(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === "P2002";
}
