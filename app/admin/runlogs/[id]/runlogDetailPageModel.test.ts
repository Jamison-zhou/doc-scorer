import { describe, expect, it } from "vitest";
import {
  buildRunlogDetailMetrics,
  formatRunlogFullTime,
  formatRunlogSize,
  formatRunlogTokensK,
  getRunlogStatusBadgeMeta,
  getRunlogStatusLabel,
  getRunlogThemeCount,
  serializeRunlogTrace,
} from "./runlogDetailPageModel";

describe("runlogDetailPageModel", () => {
  it("formats token, size, and full timestamp display values", () => {
    expect(formatRunlogTokensK(null)).toBe("0");
    expect(formatRunlogTokensK(999)).toBe("999");
    expect(formatRunlogTokensK(1500)).toBe("1.5k");

    expect(formatRunlogSize(512)).toBe("512 B");
    expect(formatRunlogSize(1536)).toBe("1.5 KB");
    expect(formatRunlogSize(2 * 1024 * 1024)).toBe("2.00 MB");

    expect(formatRunlogFullTime(null)).toBe("—");
    expect(formatRunlogFullTime(new Date("2026-05-31T09:08:07+08:00"))).toBe("2026-05-31 09:08:07");
  });

  it("maps run statuses to labels and badge classes", () => {
    expect(getRunlogStatusLabel("completed")).toBe("已完成");
    expect(getRunlogStatusLabel("running")).toBe("进行中");
    expect(getRunlogStatusLabel("queued")).toBe("排队中");
    expect(getRunlogStatusLabel("failed")).toBe("失败");
    expect(getRunlogStatusLabel("cancelled")).toBe("cancelled");

    expect(getRunlogStatusBadgeMeta("completed")).toEqual({ badgeClass: "ok", tagClass: "at-tag-ok" });
    expect(getRunlogStatusBadgeMeta("running")).toEqual({ badgeClass: "run", tagClass: "at-tag-q" });
    expect(getRunlogStatusBadgeMeta("queued")).toEqual({ badgeClass: "queue", tagClass: "at-tag-q" });
    expect(getRunlogStatusBadgeMeta("failed")).toEqual({ badgeClass: "fail", tagClass: "at-tag-fail" });
  });

  it("builds run detail metric rows from run and report data", () => {
    const metrics = buildRunlogDetailMetrics({
      status: "completed",
      started_at: new Date("2026-05-31T10:00:00+08:00"),
      completed_at: new Date("2026-05-31T10:00:03+08:00"),
      total_issues: 5,
      high_count: 1,
      mid_count: 2,
      low_count: 3,
      llm_calls: 4,
      total_tokens_input: 1500,
      total_tokens_output: 250,
      reportGroupCount: 2,
    });

    expect(metrics).toEqual([
      { lbl: "总耗时", v: "3.0", small: "s", sub: null },
      { lbl: "检出问题", v: "5", small: null, sub: "2 个章节组" },
      { lbl: "高", v: "1", small: null, sub: "需重点复核" },
      { lbl: "中", v: "2", small: null, sub: "建议修改" },
      { lbl: "低", v: "3", small: null, sub: "可忽略" },
      { lbl: "AI 调用", v: "4", small: null, sub: "1.5k 输入 / 250 输出" },
    ]);
  });

  it("uses queued/running and missing-report fallbacks in metric rows", () => {
    expect(buildRunlogDetailMetrics({
      status: "queued",
      started_at: null,
      completed_at: null,
      total_issues: null,
      high_count: null,
      mid_count: null,
      low_count: null,
      llm_calls: null,
      total_tokens_input: null,
      total_tokens_output: null,
      reportGroupCount: null,
    })[0]).toEqual({ lbl: "总耗时", v: "—", small: null, sub: "排队中" });
  });

  it("counts holistic themes and serializes trace rows for the trace panel", () => {
    expect(getRunlogThemeCount({ themes: [{}, {}] })).toBe(2);
    expect(getRunlogThemeCount(null)).toBe(0);
    expect(getRunlogThemeCount({ themes: "invalid" })).toBe(0);

    expect(serializeRunlogTrace({
      id: "t1",
      stage: "extract",
      seq: 1,
      tokens_input: 10,
      tokens_output: null,
      elapsed_ms: null,
      error: null,
      called_at: new Date("2026-05-31T10:00:00+08:00"),
      system_prompt: null,
      user_prompt: "u",
      response: null,
    })).toEqual({
      id: "t1",
      stage: "extract",
      seq: 1,
      tokens_input: 10,
      tokens_output: 0,
      elapsed_ms: 0,
      error: null,
      called_at: new Date("2026-05-31T10:00:00+08:00").toISOString(),
      system_prompt: "",
      user_prompt: "u",
      response: "",
    });
    expect(serializeRunlogTrace({
      id: "t2",
      stage: "review",
      seq: null,
      tokens_input: 0,
      tokens_output: 0,
      elapsed_ms: 0,
      error: null,
      called_at: new Date("2026-05-31T10:00:00+08:00"),
      system_prompt: "",
      user_prompt: "",
      response: "",
    }).seq).toBeNull();
  });
});
