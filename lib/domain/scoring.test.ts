/**
 * 评分模块单元测试
 *
 * 对应 spec: .review-log/2026-05-05_scoring_redesign_design.md §9 / §10.1
 */

import { describe, it, expect } from "vitest";
import { computeScore, mapWDD, scoreToGrade } from "./scoring";

// ---------------------------------------------------------------------------
// §9 真实场景验证（8 个场景）
// ---------------------------------------------------------------------------

describe("computeScore — §9 真实场景", () => {
  it("#1 完美单需求: 0/0/0 N=1 gap=0 adj=0 → 100/A", () => {
    const r = computeScore({ high: 0, mid: 0, low: 0, N: 1, missingFields: 0, llmAdjust: 0 });
    expect(r.finalScore).toBe(100);
    expect(r.grade).toBe("A");
  });

  it("#2 良好5需求纯mid: 0/8/0 N=5 gap=0 adj=0 → 83/B", () => {
    const r = computeScore({ high: 0, mid: 8, low: 0, N: 5, missingFields: 0, llmAdjust: 0 });
    expect(r.finalScore).toBe(83);
    expect(r.grade).toBe("B");
    expect(r.breakdown.WDD).toBe(4.8);
  });

  it("#3 截图那份: 5/8/5 N=10 gap=0 adj=0 → 70/C", () => {
    const r = computeScore({ high: 5, mid: 8, low: 5, N: 10, missingFields: 0, llmAdjust: 0 });
    expect(r.finalScore).toBe(70);
    expect(r.grade).toBe("C");
    expect(r.breakdown.WDD).toBe(7.9);
    // qualityFloor = 100 - 5*6 = 70, qualityRaw > 70 → quality = 70
    expect(r.breakdown.qualityFloor).toBe(70);
    expect(r.breakdown.quality).toBe(70);
  });

  it("#4 同#3 + 缺2字段: 5/8/5 N=10 gap=2 adj=0 → 58/D", () => {
    const r = computeScore({ high: 5, mid: 8, low: 5, N: 10, missingFields: 2, llmAdjust: 0 });
    expect(r.finalScore).toBe(58);
    expect(r.grade).toBe("D");
    expect(r.breakdown.completenessPenalty).toBe(12);
  });

  it("#5 灾难10需求10high: 10/0/0 N=10 gap=1 adj=-3 → 31/D", () => {
    const r = computeScore({ high: 10, mid: 0, low: 0, N: 10, missingFields: 1, llmAdjust: -3 });
    expect(r.finalScore).toBe(31);
    expect(r.grade).toBe("D");
    // qualityFloor = 100 - 10*6 = 40 < qualityRaw(60) → quality = 40
    expect(r.breakdown.qualityFloor).toBe(40);
    expect(r.breakdown.quality).toBe(40);
    expect(r.breakdown.adjust).toBe(-3);
  });

  it("#6 N=0 兜底: 3/2/1 N=0 gap=0 adj=0 → 0/D, densityDisabled=true", () => {
    const r = computeScore({ high: 3, mid: 2, low: 1, N: 0, missingFields: 0, llmAdjust: 0 });
    expect(r.finalScore).toBe(0);
    expect(r.grade).toBe("D");
    expect(r.breakdown.densityDisabled).toBe(true);
    // WDD = penalty / 1 = 3*10+2*3+1*1 = 37
    expect(r.breakdown.WDD).toBe(37);
    expect(r.breakdown.N).toBe(1);
  });

  it("#7 极端100个low: 0/0/100 N=1 gap=0 adj=0 → 0/D", () => {
    // N=1 → N_eff=3，WDD=100/3≈33.3，仍超过零边界(≈31.33)，quality=0
    const r = computeScore({ high: 0, mid: 0, low: 100, N: 1, missingFields: 0, llmAdjust: 0 });
    expect(r.finalScore).toBe(0);
    expect(r.grade).toBe("D");
    expect(r.breakdown.WDD).toBe(33.3); // 100/3, N_eff=3
    expect(r.breakdown.N).toBe(3);
  });

  it("#8 LLM拉满: 2/0/0 N=5 gap=0 adj=+5 → 91/A", () => {
    const r = computeScore({ high: 2, mid: 0, low: 0, N: 5, missingFields: 0, llmAdjust: 5 });
    expect(r.finalScore).toBe(91);
    expect(r.grade).toBe("A");
    expect(r.breakdown.adjust).toBe(5);
  });
});

// ---------------------------------------------------------------------------
// mapWDD 边界测试
// ---------------------------------------------------------------------------

describe("mapWDD — 分段线性映射边界", () => {
  it("mapWDD(0) === 100", () => {
    expect(mapWDD(0)).toBe(100);
  });

  it("mapWDD(2) === 94", () => {
    expect(mapWDD(2)).toBe(94);
  });

  it("mapWDD(8) === 70", () => {
    expect(mapWDD(8)).toBe(70);
  });

  it("mapWDD(15) === 49 (后段 ×3 斜率, 灾难仍保留梯度)", () => {
    expect(mapWDD(15)).toBe(49);
  });

  it("mapWDD(22) === 28 (新斜率下不再归零)", () => {
    expect(mapWDD(22)).toBe(28);
  });

  it("mapWDD(32) === 0 (新零边界 ≈ 31.33)", () => {
    expect(mapWDD(32)).toBe(0);
  });

  it("mapWDD(100) === 0 (超大值不出负数)", () => {
    expect(mapWDD(100)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// LLM adjust clamp 边界测试
// ---------------------------------------------------------------------------

describe("llmAdjust clamp 边界", () => {
  it("llmAdjust=100 → adjust clamped to 5", () => {
    const r = computeScore({ high: 0, mid: 0, low: 0, N: 1, missingFields: 0, llmAdjust: 100 });
    expect(r.breakdown.adjust).toBe(5);
  });

  it("llmAdjust=-100 → adjust clamped to -5", () => {
    const r = computeScore({ high: 0, mid: 0, low: 0, N: 1, missingFields: 0, llmAdjust: -100 });
    expect(r.breakdown.adjust).toBe(-5);
  });

  it("llmAdjust=NaN → adjust treated as 0", () => {
    const r = computeScore({ high: 0, mid: 0, low: 0, N: 1, missingFields: 0, llmAdjust: NaN });
    expect(r.breakdown.adjust).toBe(0);
  });

  it("llmAdjust=undefined (cast) → adjust treated as 0", () => {
    const r = computeScore({
      high: 0, mid: 0, low: 0, N: 1, missingFields: 0,
      llmAdjust: undefined as unknown as number,
    });
    expect(r.breakdown.adjust).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 高严重度地板触发
// ---------------------------------------------------------------------------

describe("高严重度地板 qualityFloor", () => {
  it("high=20 → qualityFloor=0, finalScore=0 regardless of mid/low", () => {
    const r = computeScore({ high: 20, mid: 5, low: 5, N: 10, missingFields: 0, llmAdjust: 0 });
    expect(r.breakdown.qualityFloor).toBe(0);
    expect(r.breakdown.quality).toBe(0);
    expect(r.finalScore).toBe(0);
    expect(r.grade).toBe("D");
  });

  it("high=5 → qualityFloor=70, caps qualityRaw when WDD is low", () => {
    // WDD = 5*10/100 = 0.5 → qualityRaw = 100 - 0.5*3 = 98.5
    // qualityFloor = 100 - 5*6 = 70 → quality = min(98.5, 70) = 70
    const r = computeScore({ high: 5, mid: 0, low: 0, N: 100, missingFields: 0, llmAdjust: 0 });
    expect(r.breakdown.qualityFloor).toBe(70);
    expect(r.breakdown.quality).toBe(70);
  });
});

// ---------------------------------------------------------------------------
// scoreToGrade
// ---------------------------------------------------------------------------

describe("scoreToGrade", () => {
  it("90 → A", () => expect(scoreToGrade(90)).toBe("A"));
  it("89 → B", () => expect(scoreToGrade(89)).toBe("B"));
  it("75 → B", () => expect(scoreToGrade(75)).toBe("B"));
  it("74 → C", () => expect(scoreToGrade(74)).toBe("C"));
  it("60 → C", () => expect(scoreToGrade(60)).toBe("C"));
  it("59 → D", () => expect(scoreToGrade(59)).toBe("D"));
  it("0 → D",  () => expect(scoreToGrade(0)).toBe("D"));
});

// ---------------------------------------------------------------------------
// ScoreBreakdown shape integrity
// ---------------------------------------------------------------------------

describe("ScoreBreakdown 结构完整性", () => {
  it("breakdown 包含所有必要字段", () => {
    const r = computeScore({ high: 1, mid: 2, low: 3, N: 3, missingFields: 1, llmAdjust: 1 });
    expect(r).toHaveProperty("finalScore");
    expect(r).toHaveProperty("grade");
    expect(r.breakdown).toHaveProperty("WDD");
    expect(r.breakdown).toHaveProperty("penalty");
    expect(r.breakdown).toHaveProperty("N");
    expect(r.breakdown).toHaveProperty("qualityRaw");
    expect(r.breakdown).toHaveProperty("qualityFloor");
    expect(r.breakdown).toHaveProperty("quality");
    expect(r.breakdown).toHaveProperty("completenessPenalty");
    expect(r.breakdown).toHaveProperty("adjust");
    expect(r.breakdown).toHaveProperty("densityDisabled");
  });

  it("finalScore 是整数 (Math.round 已应用)", () => {
    // WDD=4.8 → qualityRaw=82.8，经 round 应为 83
    const r = computeScore({ high: 0, mid: 8, low: 0, N: 5, missingFields: 0, llmAdjust: 0 });
    expect(Number.isInteger(r.finalScore)).toBe(true);
    expect(r.finalScore).toBe(83);
  });

  it("WDD 保留 1 位小数", () => {
    // penalty=24, N=5 → WDD=4.8
    const r = computeScore({ high: 0, mid: 8, low: 0, N: 5, missingFields: 0, llmAdjust: 0 });
    expect(r.breakdown.WDD).toBe(4.8);
  });
});
