import { describe, expect, it } from "vitest";
import {
  buildUserDetailKpis,
  buildUserScoreTrend,
  formatRunElapsed,
  formatUploadedFileSize,
  formatUserDetailTime,
  getRunStatusBadgeClass,
  getRunStatusLabel,
  hasRunIssueCounts,
} from "./userDetailPageModel";

describe("userDetailPageModel", () => {
  it("builds 30-day user KPI display rows from completed runs", () => {
    const startedAt = new Date("2026-05-30T10:00:00+08:00");
    const completedAt = new Date("2026-05-30T10:00:03+08:00");

    expect(buildUserDetailKpis({
      runs30d: 4,
      completedRuns: [
        { started_at: startedAt, completed_at: completedAt, total_tokens_input: 1200, total_tokens_output: 300 },
        { started_at: startedAt, completed_at: new Date("2026-05-30T10:00:07+08:00"), total_tokens_input: null, total_tokens_output: 700 },
      ],
    })).toEqual([
      { k: "近 30 天检测", v: "4", unit: "次", sub: "总检测次数" },
      { k: "完成率", v: "50.0", unit: "%", sub: "2 完成 / 2 其他" },
      { k: "输入 tokens", v: "1.2", unit: "k", sub: "+ 1.0k 输出" },
      { k: "平均耗时", v: "5.0", unit: "s", sub: "仅按完成的检测平均" },
    ]);
  });

  it("uses zero fallbacks for empty KPI data", () => {
    expect(buildUserDetailKpis({ runs30d: 0, completedRuns: [] })[1]).toEqual({
      k: "完成率",
      v: "0.0",
      unit: "%",
      sub: "0 完成 / 0 其他",
    });

    expect(buildUserDetailKpis({
      runs30d: 1,
      completedRuns: [
        { started_at: null, completed_at: new Date("2026-05-30T10:00:03+08:00"), total_tokens_input: 100, total_tokens_output: 100 },
      ],
    })[3]).toEqual({
      k: "平均耗时",
      v: "0.0",
      unit: "s",
      sub: "仅按完成的检测平均",
    });
  });

  it("reverses recent scores into old-to-new trend order without mutating input", () => {
    const scores = [
      { score: 90, grade: "A" },
      { score: 75, grade: "B" },
      { score: 62, grade: "C" },
    ];

    expect(buildUserScoreTrend(scores).map((item) => item.score)).toEqual([62, 75, 90]);
    expect(scores.map((item) => item.score)).toEqual([90, 75, 62]);
  });

  it("formats run status, issue counts, elapsed time, upload size, and dates like the table", () => {
    const now = new Date("2026-05-31T12:00:00+08:00");

    expect(getRunStatusLabel("completed")).toBe("已完成");
    expect(getRunStatusLabel("running")).toBe("进行中");
    expect(getRunStatusLabel("queued")).toBe("排队中");
    expect(getRunStatusLabel("failed")).toBe("失败");
    expect(getRunStatusLabel("cancelled")).toBe("cancelled");

    expect(getRunStatusBadgeClass("completed")).toBe("ok");
    expect(getRunStatusBadgeClass("running")).toBe("run");
    expect(getRunStatusBadgeClass("queued")).toBe("queue");
    expect(getRunStatusBadgeClass("failed")).toBe("fail");

    expect(hasRunIssueCounts({ high_count: null, mid_count: null, low_count: null })).toBe(false);
    expect(hasRunIssueCounts({ high_count: 0, mid_count: null, low_count: null })).toBe(true);

    expect(formatRunElapsed(new Date("2026-05-31T10:00:00+08:00"), new Date("2026-05-31T10:00:03.500+08:00"))).toBe("3.5s");
    expect(formatRunElapsed(new Date("2026-05-31T10:00:00+08:00"), null)).toBe("—");
    expect(formatUploadedFileSize(1536)).toBe("1.5 KB");
    expect(formatUserDetailTime(new Date("2026-05-31T09:05:00+08:00"), now)).toBe("今天 09:05");
    expect(formatUserDetailTime(new Date("2026-05-30T09:05:00+08:00"), now)).toBe("昨天 09:05");
    expect(formatUserDetailTime(new Date("2026-05-28T09:05:00+08:00"), now)).toBe("5/28 09:05");
    expect(formatUserDetailTime(null, now)).toBe("—");
  });
});
