import { z } from "zod";

const rosterPatchSchema = z
  .object({
    department: z.string().trim().min(1).max(120).optional(),
    name: z.string().trim().min(1).max(40).optional(),
    is_active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: "no fields to update" });

export type RosterPatchData = z.infer<typeof rosterPatchSchema>;

export interface RosterDetailErrorBody {
  error: "INVALID_INPUT" | "NOT_FOUND";
  message?: string;
}

export type RosterPatchParseResult =
  | { ok: true; data: RosterPatchData }
  | { ok: false; status: 400; body: RosterDetailErrorBody };

export function buildRosterDetailInvalidJsonBody(): RosterDetailErrorBody {
  return { error: "INVALID_INPUT" };
}

export function buildRosterDetailInvalidInputBody(message?: string): RosterDetailErrorBody {
  return { error: "INVALID_INPUT", message };
}

export function buildRosterDetailNotFoundBody(): RosterDetailErrorBody {
  return { error: "NOT_FOUND" };
}

export function buildRosterDetailSuccessBody() {
  return { ok: true };
}

export function buildRosterDetailSoftDeleteSuccessBody() {
  return { ok: true, soft: true };
}

export function parseRosterPatchBody(body: unknown): RosterPatchParseResult {
  const parsed = rosterPatchSchema.safeParse(body);
  if (parsed.success) {
    return { ok: true, data: parsed.data };
  }

  return {
    ok: false,
    status: 400,
    body: buildRosterDetailInvalidInputBody(parsed.error.issues[0]?.message),
  };
}

export function getRosterDeleteMode(roster: { user_id: string | null }): "soft" | "hard" {
  return roster.user_id ? "soft" : "hard";
}

export function buildRosterDetailSoftDeleteData() {
  return { is_active: false };
}

