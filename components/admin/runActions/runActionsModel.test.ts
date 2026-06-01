import { describe, expect, it } from "vitest";
import {
  getDeltaMetricMeta,
  getPreviewFilename,
  getPreviewStatusText,
  readFilenameFromContentDisposition,
  shouldShowConvert,
} from "./runActionsModel";

describe("runActionsModel", () => {
  it("shows conversion only for completed zero-issue runs with permission", () => {
    expect(shouldShowConvert({ isCompleted: true, canConvert: true, totalIssues: 0 })).toBe(true);
    expect(shouldShowConvert({ isCompleted: undefined, canConvert: true, totalIssues: 0 })).toBe(true);
    expect(shouldShowConvert({ isCompleted: false, canConvert: true, totalIssues: 0 })).toBe(false);
    expect(shouldShowConvert({ isCompleted: true, canConvert: false, totalIssues: 0 })).toBe(false);
    expect(shouldShowConvert({ isCompleted: true, canConvert: true, totalIssues: 1 })).toBe(false);
    expect(shouldShowConvert({ isCompleted: true, canConvert: true, totalIssues: null })).toBe(false);
  });

  it("reads filenames from Content-Disposition headers", () => {
    expect(readFilenameFromContentDisposition("attachment; filename*=UTF-8''%E9%9C%80%E6%B1%82.pdf", "x.pdf")).toBe("需求.pdf");
    expect(readFilenameFromContentDisposition('attachment; filename="report.docx"', "x.docx")).toBe("report.docx");
    expect(readFilenameFromContentDisposition(null, "fallback.pdf")).toBe("fallback.pdf");
  });

  it("derives preview filename and status text", () => {
    expect(getPreviewFilename({ kind: "loading" })).toBe("查看原文");
    expect(getPreviewStatusText({ kind: "loading" })).toContain("正在加载");
    expect(getPreviewFilename({ kind: "pdf", blobUrl: "blob:1", filename: "a.pdf" })).toBe("a.pdf");
    expect(getPreviewStatusText({ kind: "pdf", blobUrl: "blob:1", filename: "a.pdf" })).toContain("99%");
    expect(getPreviewFilename({ kind: "docx", buffer: new ArrayBuffer(0), filename: "a.docx" })).toBe("a.docx");
    expect(getPreviewStatusText({ kind: "docx", buffer: new ArrayBuffer(0), filename: "a.docx" })).toContain("95%");
    expect(getPreviewStatusText({ kind: "error", message: "boom" })).toBe("加载失败");
  });

  it("derives delta metric sign and color", () => {
    expect(getDeltaMetricMeta(2)).toEqual({ sign: "+", color: "var(--warn)" });
    expect(getDeltaMetricMeta(2, true)).toEqual({ sign: "+", color: "var(--high)" });
    expect(getDeltaMetricMeta(-1)).toEqual({ sign: "", color: "var(--ok)" });
    expect(getDeltaMetricMeta(0)).toEqual({ sign: "", color: "var(--ink-3)" });
  });
});
