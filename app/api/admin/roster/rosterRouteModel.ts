import { z } from "zod";
import type { Prisma } from "@/lib/generated/prisma";

const rosterCreateSchema = z.object({
  department: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(40),
});

const rosterBatchSchema = z.object({
  rows: z.array(rosterCreateSchema).min(1).max(500),
});

export type RosterCreateInput = z.infer<typeof rosterCreateSchema>;

export interface RosterErrorBody {
  error: "INVALID_INPUT";
  message?: string;
}

export type RosterCreateParseResult =
  | { ok: true; mode: "single"; data: RosterCreateInput }
  | { ok: true; mode: "batch"; rows: RosterCreateInput[] }
  | { ok: false; status: 400; body: RosterErrorBody };

export function buildRosterListQuery(): Prisma.EmployeeRosterFindManyArgs {
  return {
    orderBy: [{ department: "asc" }, { name: "asc" }],
    select: {
      id: true,
      department: true,
      name: true,
      is_active: true,
      created_at: true,
      user: { select: { id: true, email: true, name: true, last_login_at: true } },
    },
  };
}

export function buildRosterListBody<T>(items: T[]) {
  return { items };
}

export function buildRosterInvalidInputBody(message?: string): RosterErrorBody {
  return { error: "INVALID_INPUT", message };
}

export function buildRosterInvalidJsonBody(): RosterErrorBody {
  return buildRosterInvalidInputBody("body must be JSON");
}

export function parseRosterCreateBody(body: unknown): RosterCreateParseResult {
  const isBatch = body && typeof body === "object" && "rows" in body;
  if (isBatch) {
    const parsed = rosterBatchSchema.safeParse(body);
    if (parsed.success) {
      return { ok: true, mode: "batch", rows: parsed.data.rows };
    }

    return {
      ok: false,
      status: 400,
      body: buildRosterInvalidInputBody(parsed.error.issues[0]?.message),
    };
  }

  const parsed = rosterCreateSchema.safeParse(body);
  if (parsed.success) {
    return { ok: true, mode: "single", data: parsed.data };
  }

  return {
    ok: false,
    status: 400,
    body: buildRosterInvalidInputBody(parsed.error.issues[0]?.message),
  };
}

export function buildRosterCreateData(row: RosterCreateInput) {
  return { department: row.department, name: row.name, is_active: true };
}

export function buildRosterBatchCreateData(rows: RosterCreateInput[]) {
  return rows.map(buildRosterCreateData);
}

export function buildRosterSingleSuccessBody(id: string) {
  return { ok: true, id };
}

export function buildRosterBatchSuccessBody(created: number) {
  return { ok: true, created };
}
