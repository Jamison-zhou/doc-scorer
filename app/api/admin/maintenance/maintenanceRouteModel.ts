import { z } from "zod";

export const maintenanceBodySchema = z.object({
  action: z.enum(["gc_files", "purge_traces", "purge_login_attempts", "gc_orphan_solutions"]),
  days: z.number().int().min(1).max(365).default(30),
  // 防误删:破坏性操作必须带 confirm: true,前端弹窗确认后才传
  confirm: z.boolean().optional(),
});

export type MaintenanceBody = z.infer<typeof maintenanceBodySchema>;
export type MaintenanceAction = MaintenanceBody["action"];

export function parseMaintenanceBody(body: unknown) {
  return maintenanceBodySchema.safeParse(body);
}

export function buildInvalidInputBody(message?: string) {
  return {
    error: "INVALID_INPUT",
    ...(message ? { message } : {}),
  };
}

export function getCutoffDate(days: number, now = Date.now()): Date {
  return new Date(now - days * 86_400_000);
}

export function getMaintenanceOperator(user: { email?: string | null; name?: string | null }): string {
  return user.email ?? user.name ?? "admin";
}

export function buildConfirmRequiredBody(action: MaintenanceAction, cutoff: Date) {
  return {
    error: "CONFIRM_REQUIRED",
    message: `破坏性操作需二次确认 (传 confirm: true)。action=${action} 将影响 ${cutoff.toISOString()} 之前的数据。`,
  };
}

export function buildMaintenanceLogLine(action: MaintenanceAction, cutoff: Date, operator: string): string {
  return `[maintenance] CONFIRMED ${action} cutoff=${cutoff.toISOString()} by=${operator}`;
}

export function buildAffectedBody(affected: number) {
  return { ok: true, affected };
}

export function getOrphanSolutionIds(solutions: Array<{ id: string }>): string[] {
  return solutions.map((solution) => solution.id);
}

export function buildMaintenanceCandidatesBody(
  filesOld: number,
  tracesOld: number,
  loginsOld: number,
  orphanSolutions: number,
) {
  return {
    candidates: {
      files_older_than_30d: filesOld,
      traces_older_than_30d: tracesOld,
      login_attempts_older_than_30d: loginsOld,
      orphan_solutions: orphanSolutions,
    },
  };
}
