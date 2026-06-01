import { describe, expect, it } from "vitest";
import {
  buildPatternCandidatesListBody,
  buildPatternCandidatesListQuery,
  buildPatternCandidatesWhere,
  mapPatternCandidateRow,
  parsePatternCandidateStatusParam,
} from "./patternCandidatesRouteModel";

describe("admin pattern-candidates route model", () => {
  it("parses only supported status filters", () => {
    expect(parsePatternCandidateStatusParam("pending")).toBe("pending");
    expect(parsePatternCandidateStatusParam("promoted")).toBe("promoted");
    expect(parsePatternCandidateStatusParam("rejected")).toBe("rejected");
    expect(parsePatternCandidateStatusParam("archived")).toBeNull();
    expect(parsePatternCandidateStatusParam(null)).toBeNull();
  });

  it("builds where filters from the status query", () => {
    expect(buildPatternCandidatesWhere("pending")).toEqual({ status: "pending" });
    expect(buildPatternCandidatesWhere("bad")).toEqual({});
    expect(buildPatternCandidatesWhere(null)).toEqual({});
  });

  it("builds the list query", () => {
    expect(buildPatternCandidatesListQuery({ status: "promoted" })).toEqual({
      where: { status: "promoted" },
      orderBy: { reuse_count: "desc" },
      take: 100,
      select: {
        id: true,
        name: true,
        topic: true,
        reuse_count: true,
        industries: true,
        status: true,
        source_files: true,
        created_at: true,
        promoted_to: true,
      },
    });
  });

  it("serializes candidate rows with source-file counts", () => {
    expect(mapPatternCandidateRow({
      id: "cand_1",
      name: "预约点餐",
      topic: "booking",
      reuse_count: 12,
      industries: ["学校", "医院"],
      status: "pending",
      source_files: ["a.docx", "b.docx"],
      created_at: new Date("2026-05-31T00:00:00.000Z"),
      promoted_to: null,
    })).toEqual({
      id: "cand_1",
      name: "预约点餐",
      topic: "booking",
      reuse_count: 12,
      industries: ["学校", "医院"],
      status: "pending",
      source_files_count: 2,
      created_at: "2026-05-31T00:00:00.000Z",
      promoted_to: null,
    });

    expect(mapPatternCandidateRow({
      id: "cand_2",
      name: "支付",
      topic: "payment",
      reuse_count: 3,
      industries: null,
      status: "rejected",
      source_files: { file: "a.docx" },
      created_at: new Date("2026-05-31T00:00:00.000Z"),
      promoted_to: "module_1",
    }).source_files_count).toBe(0);
  });

  it("builds the list response body", () => {
    const row = {
      id: "cand_1",
      name: "预约点餐",
      topic: "booking",
      reuse_count: 12,
      industries: ["学校"],
      status: "pending",
      source_files: [],
      created_at: new Date("2026-05-31T00:00:00.000Z"),
      promoted_to: null,
    };

    expect(buildPatternCandidatesListBody([row])).toEqual({
      items: [mapPatternCandidateRow(row)],
    });
  });
});

