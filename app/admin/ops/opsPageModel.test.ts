import { describe, expect, it } from "vitest";
import {
  buildOpsAiStatus,
  calculateOpsFailRate,
  calculateOpsLatencyPercentiles,
  formatOpsErrorRatio,
  formatOpsTokens,
  getOpsCutoffs,
  sumOpsErrorCounts,
} from "./opsPageModel";

describe("opsPageModel", () => {
  it("builds fixed 30-day and 24-hour cutoffs", () => {
    const cutoffs = getOpsCutoffs(Date.UTC(2026, 4, 31, 0, 0, 0));

    expect(cutoffs.since30.toISOString()).toBe("2026-05-01T00:00:00.000Z");
    expect(cutoffs.since24h.toISOString()).toBe("2026-05-30T00:00:00.000Z");
  });

  it("calculates latency percentiles using current floor-index semantics", () => {
    expect(calculateOpsLatencyPercentiles([])).toEqual({ p50: 0, p95: 0 });
    expect(calculateOpsLatencyPercentiles([
      { started_at: new Date("2026-05-01T00:00:00.000Z"), completed_at: new Date("2026-05-01T00:00:04.000Z") },
      { started_at: new Date("2026-05-01T00:00:00.000Z"), completed_at: new Date("2026-05-01T00:00:01.000Z") },
      { started_at: new Date("2026-05-01T00:00:00.000Z"), completed_at: new Date("2026-05-01T00:00:03.000Z") },
      { started_at: new Date("2026-05-01T00:00:00.000Z"), completed_at: new Date("2026-05-01T00:00:02.000Z") },
    ])).toEqual({ p50: 3000, p95: 4000 });
  });

  it("calculates fail rates without dividing by zero", () => {
    expect(calculateOpsFailRate(10, 3)).toBe(30);
    expect(calculateOpsFailRate(0, 3)).toBe(0);
  });

  it("maps active LLM and latest call state into status text", () => {
    expect(buildOpsAiStatus(null, null)).toEqual({
      kind: "bad",
      line: "未启用任何配置 — 检测流程无法运行",
    });

    expect(buildOpsAiStatus({
      name: "Claude",
      api_protocol: "anthropic",
      model: "claude-sonnet",
    }, null)).toEqual({
      kind: "ok",
      line: "Claude · Anthropic API · claude-sonnet",
    });

    const failed = buildOpsAiStatus({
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

  it("formats error aggregation counts and token totals", () => {
    expect(sumOpsErrorCounts([{ stage: "extract", cnt: 2n }, { stage: "rewrite", cnt: 3n }])).toBe(5);
    expect(formatOpsErrorRatio(2n, 5)).toBe("40%");
    expect(formatOpsErrorRatio(2n, 0)).toBe("—");
    expect(formatOpsTokens(999)).toBe("999");
    expect(formatOpsTokens(1000)).toBe("1.0k");
    expect(formatOpsTokens(1_234_567)).toBe("1.23M");
  });
});
