import { describe, expect, it } from "vitest";
import {
  buildAdminHomeAiStatus,
  buildAdminHomeDailyCounts,
  buildAdminHomeSparkPath,
  buildAdminHomeSparkSlice,
  resolveAdminHomeWindow,
} from "./adminHomeModel";

describe("admin home model", () => {
  it("resolves a custom window with previous-window comparison bounds", () => {
    const window = resolveAdminHomeWindow({
      range: "custom",
      start: "2026-05-10T00:00:00.000Z",
      end: "2026-05-12T00:00:00.000Z",
    });

    expect(window.preset).toBe("custom");
    expect(window.monthStart.toISOString()).toBe("2026-05-10T00:00:00.000Z");
    expect(window.monthEnd.toISOString()).toBe("2026-05-12T00:00:00.000Z");
    expect(window.prevMonthStart.toISOString()).toBe("2026-05-08T00:00:00.000Z");
    expect(window.prevMonthEnd.toISOString()).toBe("2026-05-10T00:00:00.000Z");
    expect(window.monthLabel).toBe("2026-05");
    expect(window.daysInMonth).toBe(31);
    expect(window.year).toBe(2026);
    expect(window.month).toBe(5);
  });

  it("fills daily counts for every day in the target month window", () => {
    expect(buildAdminHomeDailyCounts([
      { d: "2026-05-02", n: 3n },
      { d: "2026-05-04", n: 2 },
    ], 2026, 5, 4)).toEqual([
      { day: "05-01", count: 0 },
      { day: "05-02", count: 3 },
      { day: "05-03", count: 0 },
      { day: "05-04", count: 2 },
    ]);
  });

  it("maps active LLM and last-call state into compact status text", () => {
    expect(buildAdminHomeAiStatus(null, null)).toEqual({
      kind: "bad",
      line: "未启用任何配置 — 检测流程无法运行",
    });

    expect(buildAdminHomeAiStatus({
      name: "Claude",
      api_protocol: "anthropic",
      model: "claude-sonnet",
    }, null)).toEqual({
      kind: "ok",
      line: "Claude · Anthropic API · claude-sonnet",
    });

    const failed = buildAdminHomeAiStatus({
      name: "OpenAI",
      api_protocol: "openai-compatible",
      model: "gpt-4o",
    }, {
      called_at: new Date("2026-05-31T12:34:00.000Z"),
      error: "timeout",
    });
    expect(failed.kind).toBe("warn");
    expect(failed.line).toContain("OpenAI · OpenAI 兼容 · gpt-4o");
    expect(failed.line).toContain("最近一次调用失败");
  });

  it("builds sparkline path and dashboard spark slice", () => {
    expect(buildAdminHomeSparkPath([1, 3, 2], 10, 10)).toBe("M 0 10 L 5 0 L 10 5");

    const days = Array.from({ length: 20 }, (_, index) => ({
      day: `05-${String(index + 1).padStart(2, "0")}`,
      count: index + 1,
    }));
    expect(buildAdminHomeSparkSlice(days, 31)).toEqual({
      sparkSlice: [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
      sparkMax: 20,
    });
  });
});
