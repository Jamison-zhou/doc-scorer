import { describe, expect, it } from "vitest";
import type { Prisma } from "@/lib/generated/prisma";
import {
  buildArchivedCaseWhere,
  buildCaseListPagination,
  buildCaseListQueryInput,
  buildCaseListResponse,
  buildCaseListWhere,
  buildManualCaseCreateData,
  buildManualSolutionCreateData,
  getCaseCreateRunBlocker,
  shouldCountArchivedCases,
} from "./casesRouteModel";

describe("admin cases route model", () => {
  it("extracts URL query parameters for schema parsing", () => {
    const url = new URL(
      "http://localhost/api/admin/cases?outcome=draft&outcome=standard&hasSolution=true&search=school&showArchived=false&standardModuleId=mod-1&page=2&pageSize=10",
    );

    expect(buildCaseListQueryInput(url)).toEqual({
      outcome: ["draft", "standard"],
      hasSolution: "true",
      search: "school",
      showArchived: "false",
      standardModuleId: "mod-1",
      page: "2",
      pageSize: "10",
    });
  });

  it("omits an empty outcome array so schema defaults can apply", () => {
    const url = new URL("http://localhost/api/admin/cases");

    expect(buildCaseListQueryInput(url).outcome).toBeUndefined();
  });

  it("builds list filters and hides archived cases by default", () => {
    const where = buildCaseListWhere({
      outcome: ["draft", "standard"],
      hasSolution: "true",
      search: "school",
      showArchived: "false",
      standardModuleId: "mod-1",
      page: 2,
      pageSize: 10,
    });

    expect(where).toEqual({
      outcome: { in: ["draft", "standard"] },
      solution_id: { not: null },
      standard_module_id: "mod-1",
      OR: [
        { title: { contains: "school", mode: "insensitive" } },
        { client_name: { contains: "school", mode: "insensitive" } },
        { requirement_theme: { contains: "school", mode: "insensitive" } },
      ],
      archived_at: null,
    });
  });

  it("supports no-solution and show-archived filters", () => {
    expect(
      buildCaseListWhere({
        hasSolution: "false",
        showArchived: "true",
        page: 1,
        pageSize: 20,
      }),
    ).toEqual({ solution_id: null });
  });

  it("builds pagination, archived count filters, and response bodies", () => {
    const baseWhere: Prisma.ProjectCaseWhereInput = {
      archived_at: null,
      outcome: { in: ["draft"] },
    };

    expect(buildCaseListPagination({ page: 3, pageSize: 25 })).toEqual({
      skip: 50,
      take: 25,
    });
    expect(shouldCountArchivedCases({ showArchived: "false" })).toBe(true);
    expect(shouldCountArchivedCases({ showArchived: "true" })).toBe(false);
    expect(buildArchivedCaseWhere(baseWhere)).toEqual({
      archived_at: { not: null },
      outcome: { in: ["draft"] },
    });
    expect(
      buildCaseListResponse({
        items: [{ id: "case-1" }],
        query: { page: 3, pageSize: 25 },
        total: 7,
        archivedTotal: 2,
      }),
    ).toEqual({
      items: [{ id: "case-1" }],
      page: 3,
      pageSize: 25,
      total: 7,
      archivedTotal: 2,
    });
  });

  it("identifies manual case creation blockers for linked runs", () => {
    expect(getCaseCreateRunBlocker(null)).toEqual({
      status: 404,
      body: { error: "RUN_NOT_FOUND" },
    });
    expect(getCaseCreateRunBlocker({ id: "run-1", cases: [{ id: "case-1" }] })).toEqual({
      status: 409,
      body: { error: "RUN_ALREADY_LINKED", message: "该 run 已绑定 case case-1" },
    });
    expect(getCaseCreateRunBlocker({ id: "run-1", cases: [] })).toBeNull();
  });

  it("builds manual solution and project case create payloads", () => {
    const input = {
      title: "食堂订餐",
      requirement_run_id: "run-1",
      manual_requirement: "订餐需求",
      client_name: "测试客户",
      solution_text: "方案正文",
    };

    expect(buildManualSolutionCreateData(input, "user-1")).toEqual({
      user_id: "user-1",
      title: "食堂订餐 · 方案",
      body: "方案正文",
      source: "manual",
    });
    expect(buildManualSolutionCreateData({ ...input, solution_text: undefined }, "user-1")).toBeNull();
    expect(buildManualCaseCreateData(input, "sol-1")).toEqual({
      title: "食堂订餐",
      requirement_run_id: "run-1",
      manual_requirement: "订餐需求",
      client_name: "测试客户",
      solution_id: "sol-1",
      source: "manual",
      outcome: "draft",
    });
  });
});
