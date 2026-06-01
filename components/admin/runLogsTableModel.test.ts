import { describe, expect, it } from "vitest";
import {
  buildRunLogGradeTagClass,
  buildRunLogStatusBadgeMeta,
  buildRunLogsLatencyRows,
  buildRunLogsPagination,
  buildRunLogsExportHref,
  buildRunLogsQueryString,
  buildRunLogsStatsSummary,
  buildRunLogsStatusChips,
  buildRunLogsTokenCardState,
  buildRunLogsTokenUsage,
  formatRunLogDuration,
  formatRunLogTime,
  formatRunLogTokenK,
  isRunLogsInitialRequest,
} from "./runLogsTableModel";

describe("run logs table model", () => {
  it("formats run timestamps relative to a supplied current date", () => {
    const now = new Date(2026, 4, 31, 12, 0, 0);
    expect(formatRunLogTime(null, now)).toBe("—");
    expect(formatRunLogTime(new Date(2026, 4, 31, 9, 5, 7).toISOString(), now)).toBe("09:05:07");
    expect(formatRunLogTime(new Date(2026, 4, 30, 8, 4, 3).toISOString(), now)).toBe("昨天 08:04");
    expect(formatRunLogTime(new Date(2026, 4, 29, 7, 3, 2).toISOString(), now)).toBe("5/29 07:03");
  });

  it("formats durations and compact token counts", () => {
    expect(formatRunLogDuration(null, "2026-05-31T00:00:01.000Z")).toBe("—");
    expect(formatRunLogDuration("2026-05-31T00:00:00.000Z", "2026-05-31T00:00:00.250Z")).toBe("250ms");
    expect(formatRunLogDuration("2026-05-31T00:00:00.000Z", "2026-05-31T00:00:02.500Z")).toBe("2.5s");
    expect(formatRunLogTokenK(null)).toBe("0");
    expect(formatRunLogTokenK(999)).toBe("999");
    expect(formatRunLogTokenK(1200)).toBe("1.2k");
  });

  it("builds filter query strings and detects the initial list state", () => {
    expect(buildRunLogsQueryString({
      statusFilter: "failed",
      userFilter: "user_1",
      qDebounced: "合同",
      page: 2,
    })).toBe("status=failed&user=user_1&q=%E5%90%88%E5%90%8C&pageSize=20&page=2");

    expect(buildRunLogsExportHref("status=failed&pageSize=20&page=1")).toBe(
      "/api/admin/runlogs/export?status=failed&pageSize=20&page=1",
    );

    expect(isRunLogsInitialRequest({
      statusFilter: "all",
      userFilter: "all",
      qDebounced: "",
      page: 1,
    })).toBe(true);
    expect(isRunLogsInitialRequest({
      statusFilter: "all",
      userFilter: "all",
      qDebounced: "x",
      page: 1,
    })).toBe(false);
  });

  it("builds stats summary and token usage display metadata", () => {
    expect(buildRunLogsStatsSummary(null)).toBe("加载中…");
    expect(buildRunLogsStatsSummary({
      total: 1234,
      p50: 1000,
      p95: 2500,
      p99: 9000,
      failRate: 12.345,
      providers: [],
    })).toBe("1,234 次检测 · P95 2.5s · 失败率 12.3%");

    const usage = buildRunLogsTokenUsage([
      { name: "a", tIn: 1_500, tOut: 500 },
      { name: "b", tIn: 500, tOut: 1_000_000 },
    ]);
    expect(usage).toMatchObject({
      inputTotal: 2000,
      outputTotal: 1000500,
      total: 1002500,
      totalLabel: "1.00M",
      inputLabel: "2.0k",
      outputLabel: "1.00M",
    });
    expect(usage.inputPercent).toBeCloseTo(0.19950124688279303);
    expect(usage.outputPercent).toBeCloseTo(99.80049875311721);
  });

  it("builds latency rows for the stats panel", () => {
    expect(buildRunLogsLatencyRows(undefined)).toEqual([
      { label: "一半在此内", value: "—", hint: "中位数" },
      { label: "95% 在此内", value: "—", hint: "多数情况" },
      { label: "最长", value: "—", hint: "长文档" },
    ]);

    expect(buildRunLogsLatencyRows({
      total: 1,
      p50: 1234,
      p95: 5678,
      p99: 9012,
      failRate: 0,
      providers: [],
    })).toEqual([
      { label: "一半在此内", value: "1.2", hint: "中位数" },
      { label: "95% 在此内", value: "5.7", hint: "多数情况" },
      { label: "最长", value: "9.0", hint: "长文档" },
    ]);
  });

  it("builds token card state for loading, empty, and ready states", () => {
    expect(buildRunLogsTokenCardState(undefined)).toEqual({ state: "loading" });
    expect(buildRunLogsTokenCardState({
      total: 0,
      p50: 0,
      p95: 0,
      p99: 0,
      failRate: 0,
      providers: [],
    })).toEqual({ state: "empty" });

    expect(buildRunLogsTokenCardState({
      total: 1,
      p50: 0,
      p95: 0,
      p99: 0,
      failRate: 0,
      providers: [{ name: "openai", tIn: 2000, tOut: 1000 }],
    })).toMatchObject({
      state: "ready",
      usage: {
        total: 3000,
        totalLabel: "3.0k",
        inputLabel: "2.0k",
        outputLabel: "1.0k",
      },
    });
  });

  it("maps status and grade display classes", () => {
    expect(buildRunLogStatusBadgeMeta("completed")).toEqual({
      className: "ok",
      tagClassName: "at-tag-ok",
      label: "完成",
    });
    expect(buildRunLogStatusBadgeMeta("failed")).toEqual({
      className: "fail",
      tagClassName: "at-tag-fail",
      label: "失败",
    });
    expect(buildRunLogStatusBadgeMeta("custom")).toEqual({
      className: "fail",
      tagClassName: "at-tag-q",
      label: "custom",
    });

    expect(buildRunLogGradeTagClass("A")).toBe("at-tag-ok");
    expect(buildRunLogGradeTagClass("B")).toBe("at-tag-accent");
    expect(buildRunLogGradeTagClass("C")).toBe("at-tag-mid");
    expect(buildRunLogGradeTagClass("D")).toBe("at-tag-fail");
  });

  it("builds status chips in the fixed display order", () => {
    expect(buildRunLogsStatusChips({
      all: 8,
      completed: 5,
      running: 1,
      queued: 2,
      failed: 0,
    })).toEqual([
      { key: "all", label: "全部", count: 8 },
      { key: "completed", label: "完成", count: 5 },
      { key: "running", label: "进行中", count: 1 },
      { key: "queued", label: "排队", count: 2 },
      { key: "failed", label: "失败", count: 0 },
    ]);
  });

  it("builds pagination state for the table footer", () => {
    expect(buildRunLogsPagination({ page: 1, total: 0, pageSize: 20 })).toEqual({
      totalPages: 1,
      canPrev: false,
      canNext: false,
      prevPage: 1,
      nextPage: 1,
    });

    expect(buildRunLogsPagination({ page: 2, total: 45, pageSize: 20 })).toEqual({
      totalPages: 3,
      canPrev: true,
      canNext: true,
      prevPage: 1,
      nextPage: 3,
    });

    expect(buildRunLogsPagination({ page: 5, total: 45, pageSize: 20 })).toMatchObject({
      totalPages: 3,
      canPrev: true,
      canNext: false,
      prevPage: 4,
      nextPage: 3,
    });
  });
});
