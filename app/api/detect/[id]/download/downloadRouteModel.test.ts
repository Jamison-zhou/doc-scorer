import { describe, expect, it } from "vitest";
import {
  buildDownloadAttachmentHeaders,
  buildDownloadError,
  buildDownloadFilename,
  buildPrettyReportBody,
  canDownloadRun,
  formatDownloadDate,
  getDownloadStatusBlocker,
} from "./downloadRouteModel";

describe("detect download route model", () => {
  it("builds download error bodies with no-store headers", () => {
    expect(buildDownloadError("UNAUTHORIZED", "未登录")).toEqual({
      status: 401,
      body: { error: "UNAUTHORIZED", message: "未登录" },
      headers: { "Cache-Control": "no-store" },
    });
    expect(buildDownloadError("NOT_FOUND", "记录不存在", 404)).toMatchObject({
      status: 404,
      body: { error: "NOT_FOUND", message: "记录不存在" },
    });
  });

  it("allows owners and admins to download runs", () => {
    expect(canDownloadRun({ userId: "user-1", role: "presales" }, { userId: "user-1" })).toBe(true);
    expect(canDownloadRun({ userId: "admin-1", role: "admin" }, { userId: "user-1" })).toBe(true);
    expect(canDownloadRun({ userId: "user-2", role: "presales" }, { userId: "user-1" })).toBe(false);
  });

  it("blocks downloads until a run is completed", () => {
    expect(getDownloadStatusBlocker("completed")).toBeNull();
    expect(getDownloadStatusBlocker("queued")).toEqual({
      status: 409,
      body: {
        error: "REPORT_NOT_READY",
        message: "报告尚未生成完成",
        status: "queued",
      },
      headers: { "Cache-Control": "no-store" },
    });
  });

  it("formats report JSON body defensively", () => {
    expect(buildPrettyReportBody({ issues: [{ id: "i1" }] })).toContain('\n  "issues"');
    expect(JSON.parse(buildPrettyReportBody(null))).toEqual({});
  });

  it("builds UTC filenames and attachment headers", () => {
    expect(formatDownloadDate(new Date("2026-05-03T23:30:00.000Z"))).toBe("2026-05-03");
    expect(buildDownloadFilename("run-1", new Date("2026-05-03T10:00:00.000Z"))).toBe(
      "report-run-1-2026-05-03.json",
    );

    expect(buildDownloadAttachmentHeaders("report-run-1-2026-05-03.json")).toEqual({
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="report-run-1-2026-05-03.json"',
      "Cache-Control": "no-store",
    });
  });
});
