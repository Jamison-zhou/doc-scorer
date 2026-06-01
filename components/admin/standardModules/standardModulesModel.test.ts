import { describe, expect, it } from "vitest";
import type { CandidateRow, ModuleRow } from "./standardModulesTypes";
import {
  countActiveModules,
  countPendingCandidates,
  isLowUsage,
  relativeTime,
  sortModules,
  STATUS_LABEL,
  STATUS_TAG_CLASS,
} from "./standardModulesModel";

function moduleRow(overrides: Partial<ModuleRow> & { id: string }): ModuleRow {
  return {
    name: `模块 ${overrides.id}`,
    version: "1.0.0",
    description: "",
    is_active: true,
    promoted_at: "2026-01-01T00:00:00.000Z",
    promoted_by: "admin",
    candidate_topic: null,
    usage_count: 0,
    last_used_at: null,
    owner_name: null,
    ...overrides,
  };
}

function candidateRow(overrides: Partial<CandidateRow> & { id: string }): CandidateRow {
  return {
    name: `候选 ${overrides.id}`,
    topic: overrides.id,
    reuse_count: 1,
    industries: null,
    status: "pending",
    source_files_count: 1,
    created_at: "2026-01-01T00:00:00.000Z",
    promoted_to: null,
    ...overrides,
  };
}

describe("standardModulesModel", () => {
  it("formats relative time with an injected current time", () => {
    const now = new Date("2026-05-30T12:00:00Z").getTime();

    expect(relativeTime("2026-05-30T11:59:40Z", now)).toBe("刚刚");
    expect(relativeTime("2026-05-30T11:42:00Z", now)).toBe("18 分钟前");
    expect(relativeTime("2026-05-30T08:00:00Z", now)).toBe("4 小时前");
    expect(relativeTime("2026-05-25T12:00:00Z", now)).toBe("5 天前");
    expect(relativeTime("2026-04-15T12:00:00Z", now)).toBe("1 个月前");
  });

  it("detects low-usage modules", () => {
    const now = new Date("2026-05-30T12:00:00Z").getTime();

    expect(isLowUsage(moduleRow({ id: "popular", usage_count: 3, last_used_at: null }), now)).toBe(false);
    expect(isLowUsage(moduleRow({ id: "never-used", usage_count: 0, last_used_at: null }), now)).toBe(true);
    expect(isLowUsage(moduleRow({ id: "recent", usage_count: 2, last_used_at: "2026-05-01T12:00:00Z" }), now)).toBe(false);
    expect(isLowUsage(moduleRow({ id: "stale", usage_count: 2, last_used_at: "2025-09-01T12:00:00Z" }), now)).toBe(true);
  });

  it("sorts modules by usage and promoted time", () => {
    const modules = [
      moduleRow({ id: "a", usage_count: 3, promoted_at: "2026-01-01T00:00:00Z" }),
      moduleRow({ id: "b", usage_count: 8, promoted_at: "2026-03-01T00:00:00Z" }),
      moduleRow({ id: "c", usage_count: 1, promoted_at: "2026-02-01T00:00:00Z" }),
    ];

    expect(sortModules(modules, "usage_count", "desc").map((module) => module.id)).toEqual(["b", "a", "c"]);
    expect(sortModules(modules, "usage_count", "asc").map((module) => module.id)).toEqual(["c", "a", "b"]);
    expect(sortModules(modules, "promoted_at", "desc").map((module) => module.id)).toEqual(["b", "c", "a"]);
    expect(sortModules(modules, "promoted_at", "asc").map((module) => module.id)).toEqual(["a", "c", "b"]);
  });

  it("counts active modules and pending candidates", () => {
    expect(countActiveModules([
      moduleRow({ id: "a", is_active: true }),
      moduleRow({ id: "b", is_active: false }),
    ])).toBe(1);

    expect(countPendingCandidates([
      candidateRow({ id: "a", status: "pending" }),
      candidateRow({ id: "b", status: "promoted" }),
      candidateRow({ id: "c", status: "rejected" }),
    ])).toBe(1);
  });

  it("defines status labels and tag classes", () => {
    expect(STATUS_LABEL.pending).toBe("待审核");
    expect(STATUS_TAG_CLASS.promoted).toBe("at-tag-ok");
  });
});
