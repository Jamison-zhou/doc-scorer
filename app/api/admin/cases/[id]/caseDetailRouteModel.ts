import type { CaseUpdateInput } from "@/lib/domain/cases/schemas";

export interface StandardModuleChange {
  oldModuleId: string | null;
  newModuleId: string | null | undefined;
  moduleChanged: boolean;
}

export function buildCaseDetailResponse<TCase>(projectCase: TCase) {
  return { case: projectCase };
}

export function buildDeleteCaseResponse() {
  return { ok: true };
}

export function buildCaseUpdateData(input: CaseUpdateInput, reviewerId: string) {
  return {
    ...input,
    reviewer_id: reviewerId,
  };
}

export function getStandardModuleChange(
  oldModuleId: string | null,
  input: Partial<Pick<CaseUpdateInput, "standard_module_id">>,
): StandardModuleChange {
  const hasNewModuleId = Object.prototype.hasOwnProperty.call(input, "standard_module_id");
  const newModuleId = hasNewModuleId ? input.standard_module_id : undefined;

  return {
    oldModuleId,
    newModuleId,
    moduleChanged: newModuleId !== undefined && newModuleId !== oldModuleId,
  };
}

export function buildStandardModuleUsageUpdates(change: StandardModuleChange, now = new Date()) {
  if (!change.moduleChanged) return [];

  const updates = [];
  if (change.oldModuleId) {
    updates.push({
      id: change.oldModuleId,
      data: { usage_count: { decrement: 1 } },
    });
  }
  if (change.newModuleId) {
    updates.push({
      id: change.newModuleId,
      data: { usage_count: { increment: 1 }, last_used_at: now },
    });
  }

  return updates;
}

export function isPrismaRecordNotFoundError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2025";
}
