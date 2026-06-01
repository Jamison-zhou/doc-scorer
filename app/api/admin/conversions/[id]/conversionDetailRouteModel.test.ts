import { describe, expect, it } from "vitest";
import {
  buildConversionDetailBody,
  buildConversionDetailNotFoundBody,
  buildConversionDetailQuery,
  mapConversionDetailRow,
} from "./conversionDetailRouteModel";

describe("admin conversion detail route model", () => {
  it("builds the detail query", () => {
    expect(buildConversionDetailQuery("conv_1")).toEqual({
      where: { id: "conv_1" },
      select: {
        id: true,
        run_id: true,
        status: true,
        output: true,
        error_message: true,
        created_at: true,
        completed_at: true,
        user: { select: { id: true, name: true, email: true } },
        run: {
          select: {
            id: true,
            project_name: true,
            total_issues: true,
            file: { select: { filename: true } },
          },
        },
      },
    });
  });

  it("builds the not-found body", () => {
    expect(buildConversionDetailNotFoundBody()).toEqual({
      error: "NOT_FOUND",
      message: "转换记录不存在",
    });
  });

  it("serializes a full conversion detail row", () => {
    expect(mapConversionDetailRow({
      id: "conv_1",
      run_id: "run_1",
      status: "completed",
      output: { modules: [] },
      error_message: null,
      created_at: new Date("2026-05-31T00:00:00.000Z"),
      completed_at: new Date("2026-05-31T00:01:00.000Z"),
      user: { id: "user_1", name: "Alice", email: "a@example.com" },
      run: {
        id: "run_1",
        project_name: "项目 A",
        total_issues: 3,
        file: { filename: "需求.docx" },
      },
    })).toEqual({
      id: "conv_1",
      run_id: "run_1",
      status: "completed",
      output: { modules: [] },
      error_message: null,
      created_at: "2026-05-31T00:00:00.000Z",
      completed_at: "2026-05-31T00:01:00.000Z",
      user: { id: "user_1", name: "Alice", email: "a@example.com" },
      project_name: "项目 A",
      filename: "需求.docx",
      total_issues: 3,
    });
  });

  it("serializes nullable run, file, and completed fields", () => {
    const detail = mapConversionDetailRow({
      id: "conv_2",
      run_id: "run_2",
      status: "failed",
      output: null,
      error_message: "failed",
      created_at: new Date("2026-05-31T00:00:00.000Z"),
      completed_at: null,
      user: null,
      run: null,
    });

    expect(detail.completed_at).toBeNull();
    expect(detail.project_name).toBeNull();
    expect(detail.filename).toBeNull();
    expect(detail.total_issues).toBeNull();
  });

  it("builds the detail response body", () => {
    const row = {
      id: "conv_1",
      run_id: "run_1",
      status: "completed",
      output: null,
      error_message: null,
      created_at: new Date("2026-05-31T00:00:00.000Z"),
      completed_at: null,
      user: null,
      run: null,
    };

    expect(buildConversionDetailBody(row)).toEqual(mapConversionDetailRow(row));
  });
});

