/**
 * lib/domain/cases/schemas.test.ts
 *
 * Phase A — case zod schemas 单测,只验关键边界:
 *   - createSchema 至少要一个需求源 (run_id 或 manual_requirement)
 *   - createSchema title 1~120 字
 *   - updateSchema 必须至少一个 field
 *   - listQuery outcome 数组 ∈ enum
 */

import { describe, it, expect } from "vitest";
import {
  caseCreateSchema,
  caseUpdateSchema,
  caseListQuerySchema,
  attachSolutionAdminSchema,
} from "./schemas";

describe("caseCreateSchema", () => {
  it("title + manual_requirement 通过", () => {
    const r = caseCreateSchema.safeParse({
      title: "智慧园区方案",
      manual_requirement: "200 路 IPC 接入,实时报警",
    });
    expect(r.success).toBe(true);
  });

  it("title + requirement_run_id 通过", () => {
    const r = caseCreateSchema.safeParse({
      title: "x",
      requirement_run_id: "run-123",
    });
    expect(r.success).toBe(true);
  });

  it("缺需求源 → 失败", () => {
    const r = caseCreateSchema.safeParse({ title: "x" });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues[0]?.message).toContain("requirement_run_id");
    }
  });

  it("title 空 → 失败", () => {
    const r = caseCreateSchema.safeParse({
      title: "  ",
      manual_requirement: "x",
    });
    expect(r.success).toBe(false);
  });

  it("title >120 → 失败", () => {
    const r = caseCreateSchema.safeParse({
      title: "x".repeat(121),
      manual_requirement: "y",
    });
    expect(r.success).toBe(false);
  });

  it("solution_text 一并提供 → 通过", () => {
    const r = caseCreateSchema.safeParse({
      title: "x",
      manual_requirement: "y",
      solution_text: "标准模块 A + 定制 B",
    });
    expect(r.success).toBe(true);
  });
});

describe("caseUpdateSchema", () => {
  it("空对象 → 失败", () => {
    const r = caseUpdateSchema.safeParse({});
    expect(r.success).toBe(false);
  });

  it("仅 outcome → 通过", () => {
    const r = caseUpdateSchema.safeParse({ outcome: "standard" });
    expect(r.success).toBe(true);
  });

  it("非法 outcome → 失败", () => {
    const r = caseUpdateSchema.safeParse({ outcome: "wat" });
    expect(r.success).toBe(false);
  });

  it("standard_module_id string → 通过", () => {
    const r = caseUpdateSchema.safeParse({ standard_module_id: "mod-abc" });
    expect(r.success).toBe(true);
  });

  it("standard_module_id null → 通过（清除关联）", () => {
    const r = caseUpdateSchema.safeParse({ standard_module_id: null });
    expect(r.success).toBe(true);
  });

  it("standard_module_id 空字符串 → 失败", () => {
    const r = caseUpdateSchema.safeParse({ standard_module_id: "" });
    expect(r.success).toBe(false);
  });
});

describe("caseListQuerySchema", () => {
  it("空 query → 默认 page=1 pageSize=20", () => {
    const r = caseListQuerySchema.safeParse({});
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.page).toBe(1);
      expect(r.data.pageSize).toBe(20);
    }
  });

  it("outcome 多值 → 通过", () => {
    const r = caseListQuerySchema.safeParse({
      outcome: ["draft", "standard"],
    });
    expect(r.success).toBe(true);
  });

  it("outcome 含非法值 → 失败", () => {
    const r = caseListQuerySchema.safeParse({
      outcome: ["draft", "wat"],
    });
    expect(r.success).toBe(false);
  });

  it("page=0 → 失败", () => {
    const r = caseListQuerySchema.safeParse({ page: "0" });
    expect(r.success).toBe(false);
  });

  it("standardModuleId → 通过", () => {
    const r = caseListQuerySchema.safeParse({ standardModuleId: "mod-xyz" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.standardModuleId).toBe("mod-xyz");
  });
});

describe("attachSolutionAdminSchema", () => {
  it("text 必填", () => {
    const r = attachSolutionAdminSchema.safeParse({});
    expect(r.success).toBe(false);
  });

  it("text 非空 → 通过", () => {
    const r = attachSolutionAdminSchema.safeParse({ text: "标准方案" });
    expect(r.success).toBe(true);
  });
});
