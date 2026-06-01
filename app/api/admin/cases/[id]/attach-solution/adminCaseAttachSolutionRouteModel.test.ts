import { describe, expect, it } from "vitest";
import {
  buildAdminCaseAttachSolutionAlreadyAttachedBody,
  buildAdminCaseAttachSolutionCaseQuery,
  buildAdminCaseAttachSolutionInvalidJsonBody,
  buildAdminCaseAttachSolutionNotFoundBody,
  buildAdminCaseAttachSolutionSuccessBody,
  buildAdminCaseAttachSolutionUpdateData,
  buildAdminCaseSolutionCreateData,
  parseAdminCaseAttachSolutionBody,
} from "./adminCaseAttachSolutionRouteModel";

describe("adminCaseAttachSolutionRouteModel", () => {
  it("parses and trims a valid manual solution body", () => {
    expect(parseAdminCaseAttachSolutionBody({ text: "  solution text  ", title: "  Custom  " })).toEqual({
      ok: true,
      data: { text: "solution text", title: "Custom" },
    });
  });

  it("returns invalid input for bad JSON or invalid body fields", () => {
    expect(buildAdminCaseAttachSolutionInvalidJsonBody()).toEqual({
      error: "INVALID_INPUT",
      message: "body must be JSON",
    });
    expect(parseAdminCaseAttachSolutionBody({ text: "" })).toEqual({
      ok: false,
      status: 400,
      body: { error: "INVALID_INPUT", message: "solution text required" },
    });
  });

  it("builds the case lookup query", () => {
    expect(buildAdminCaseAttachSolutionCaseQuery("case_1")).toEqual({
      where: { id: "case_1" },
      select: { id: true, title: true, solution_id: true },
    });
  });

  it("builds not-found, conflict, and success bodies", () => {
    expect(buildAdminCaseAttachSolutionNotFoundBody()).toEqual({ error: "NOT_FOUND" });
    expect(buildAdminCaseAttachSolutionAlreadyAttachedBody()).toEqual({
      error: "SOLUTION_ALREADY_ATTACHED",
      message: "该 case 已有方案,先解绑再换",
    });
    expect(buildAdminCaseAttachSolutionSuccessBody("solution_1")).toEqual({
      ok: true,
      solutionId: "solution_1",
    });
  });

  it("builds solution create and case update payloads", () => {
    expect(
      buildAdminCaseSolutionCreateData({
        userId: "admin_1",
        caseTitle: "Case A",
        text: "方案正文",
        title: undefined,
      }),
    ).toEqual({
      user_id: "admin_1",
      title: "Case A · 方案",
      body: "方案正文",
      source: "manual",
    });
    expect(
      buildAdminCaseSolutionCreateData({
        userId: "admin_1",
        caseTitle: "Case A",
        text: "方案正文",
        title: "自定义方案",
      }),
    ).toMatchObject({ title: "自定义方案" });
    expect(buildAdminCaseAttachSolutionUpdateData("solution_1")).toEqual({
      solution_id: "solution_1",
    });
  });
});
