export interface StandardModuleWithPromotedAt {
  promoted_at: Date;
}

export interface StandardModulePatchParseResult {
  ok: boolean;
  isActive?: boolean;
  body?: ReturnType<typeof buildStandardModuleInvalidInputBody>;
}

export function buildStandardModuleNotFoundBody() {
  return { error: "NOT_FOUND" };
}

export function buildStandardModuleInvalidInputBody(message: string) {
  return {
    error: "INVALID_INPUT",
    message,
  };
}

export function buildStandardModuleDetailResponseBody<TModule extends StandardModuleWithPromotedAt>(
  module: TModule,
) {
  return {
    module: {
      ...module,
      promoted_at: module.promoted_at.toISOString(),
    },
  };
}

export function parseStandardModulePatchBody(body: unknown): StandardModulePatchParseResult {
  const isActive = (body as { is_active?: unknown } | null)?.is_active;
  if (typeof isActive === "boolean") {
    return { ok: true, isActive };
  }

  return {
    ok: false,
    body: buildStandardModuleInvalidInputBody("is_active must be boolean"),
  };
}

export function buildStandardModuleUpdateData(isActive: boolean) {
  return {
    is_active: isActive,
  };
}

export function buildStandardModuleUpdateBody<TUpdated extends { id: string; is_active: boolean }>(
  updated: TUpdated,
) {
  return {
    ok: true,
    module: updated,
  };
}
