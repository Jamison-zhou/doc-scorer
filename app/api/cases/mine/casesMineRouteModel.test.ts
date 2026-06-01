import { describe, expect, it } from "vitest";
import {
  buildCasesMineCacheHeaders,
  buildCasesMineResponseBody,
  buildCasesMineTake,
  buildCasesMineUnauthorizedBody,
  buildCasesMineWhere,
  parseCasesMineQuery,
} from "./casesMineRouteModel";

describe("cases mine route model", () => {
  it("builds stable unauthorized body and cache headers", () => {
    expect(buildCasesMineUnauthorizedBody()).toEqual({ error: "UNAUTHORIZED" });
    expect(buildCasesMineCacheHeaders()).toEqual({ "Cache-Control": "no-store" });
  });

  it("parses list query limits and cursor dates", () => {
    expect(parseCasesMineQuery(new URL("http://localhost/api/cases/mine"))).toEqual({
      limit: 20,
      cursorDate: null,
    });
    expect(parseCasesMineQuery(new URL("http://localhost/api/cases/mine?limit=0"))).toEqual({
      limit: 1,
      cursorDate: null,
    });
    expect(parseCasesMineQuery(new URL("http://localhost/api/cases/mine?limit=200"))).toEqual({
      limit: 100,
      cursorDate: null,
    });
    expect(parseCasesMineQuery(new URL("http://localhost/api/cases/mine?limit=bad&cursor=bad"))).toEqual({
      limit: 20,
      cursorDate: null,
    });
    expect(
      parseCasesMineQuery(new URL("http://localhost/api/cases/mine?cursor=2026-05-31T00:00:00.000Z")),
    ).toEqual({
      limit: 20,
      cursorDate: new Date("2026-05-31T00:00:00.000Z"),
    });
  });

  it("builds where and take values for Prisma queries", () => {
    const cursorDate = new Date("2026-05-31T00:00:00.000Z");

    expect(buildCasesMineWhere("user-1", null)).toEqual({
      requirement_run: { user_id: "user-1" },
    });
    expect(buildCasesMineWhere("user-1", cursorDate)).toEqual({
      requirement_run: { user_id: "user-1" },
      created_at: { lt: cursorDate },
    });
    expect(buildCasesMineTake(20)).toBe(21);
  });

  it("maps rows into paged response bodies", () => {
    const rows = [
      {
        id: "case-1",
        title: "Case 1",
        outcome: "draft",
        solution_id: null,
        created_at: new Date("2026-05-31T02:00:00.000Z"),
        requirement_run_id: "run-1",
      },
      {
        id: "case-2",
        title: "Case 2",
        outcome: "standard",
        solution_id: "solution-2",
        created_at: new Date("2026-05-31T01:00:00.000Z"),
        requirement_run_id: "run-2",
      },
    ];

    expect(buildCasesMineResponseBody(rows, 1)).toEqual({
      items: [
        {
          caseId: "case-1",
          runId: "run-1",
          title: "Case 1",
          outcome: "draft",
          hasSolution: false,
          createdAt: "2026-05-31T02:00:00.000Z",
        },
      ],
      hasMore: true,
      nextCursor: "2026-05-31T02:00:00.000Z",
    });
    expect(buildCasesMineResponseBody(rows.slice(0, 1), 20)).toEqual({
      items: [
        {
          caseId: "case-1",
          runId: "run-1",
          title: "Case 1",
          outcome: "draft",
          hasSolution: false,
          createdAt: "2026-05-31T02:00:00.000Z",
        },
      ],
      hasMore: false,
    });
  });
});
