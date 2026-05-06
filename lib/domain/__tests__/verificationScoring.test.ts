/**
 * lib/domain/__tests__/verificationScoring.test.ts
 *
 * 验证模式评分计算单元测试（T01~T12 + T13~T16）
 *
 * 设计文档 §6、§10 + 用户补充 Q3/Q4/Q5/S1~S5
 */

import { describe, it, expect, vi } from "vitest";
import { computeVerificationScore } from "../scoring";
import type { VerificationScoreInput, ScoreBreakdown } from "../scoring";

// ---------------------------------------------------------------------------
// Helper: 构造 v1 ScoreBreakdown（测试用）
// ---------------------------------------------------------------------------

function makeV1Breakdown(opts: {
  N?: number;
  completenessPenalty?: number;
}): ScoreBreakdown {
  const N = opts.N ?? 5;
  const completenessPenalty = opts.completenessPenalty ?? 0;
  return {
    finalScore: 50,
    grade: "D",
    breakdown: {
      WDD: 10,
      penalty: 50,
      N,
      qualityRaw: 60,
      qualityFloor: 80,
      quality: 60,
      completenessPenalty,
      adjust: 0,
      densityDisabled: false,
    },
  };
}

// ---------------------------------------------------------------------------
// T02: v1→v2 验证：全部 resolved（H=3 全解决）→ score 应大幅上升
// ---------------------------------------------------------------------------

describe("T02: 全部 resolved", () => {
  it("3H 全解决 → effHigh=0, score 从 D 升到 A/B", () => {
    const input: VerificationScoreInput = {
      v1Breakdown: makeV1Breakdown({ N: 5 }),
      v1HighCount: 3,
      v1MidCount: 0,
      v1LowCount: 0,
      resolvedHigh: 3,
      resolvedMid: 0,
      resolvedLow: 0,
      progressAdjust: 0,
    };
    const result = computeVerificationScore(input);
    // effHigh=0, effMid=0, effLow=0 → 100
    expect(result.finalScore).toBe(100);
    expect(result.grade).toBe("A");
  });
});

// ---------------------------------------------------------------------------
// T03: v1→v2 验证：全部 persists（无解决）→ score 与 v1 相同
// ---------------------------------------------------------------------------

describe("T03: 全部 persists", () => {
  it("H=3 全 persists → effHigh=3, score 等于 v1 相同输入", () => {
    const input: VerificationScoreInput = {
      v1Breakdown: makeV1Breakdown({ N: 5 }),
      v1HighCount: 3,
      v1MidCount: 0,
      v1LowCount: 0,
      resolvedHigh: 0,
      resolvedMid: 0,
      resolvedLow: 0,
      progressAdjust: 0,
    };
    const result = computeVerificationScore(input);
    // effHigh=3, effMid=0, effLow=0, N=5
    // qualityFloor = 100 - 3*6 = 82; WDD = 30/5 = 6; qualityRaw = 94 - (6-2)*4 = 78; quality = min(78,82) = 78; score = 78
    expect(result.finalScore).toBe(78);
    expect(result.grade).toBe("B"); // 78 → B（75-89）
  });
});

// ---------------------------------------------------------------------------
// T04: mixed（2H resolved，1H persists，cant_tell 算 persists）
// ---------------------------------------------------------------------------

describe("T04: mixed resolved/persists/cant_tell", () => {
  it("H=3: 2 resolved, 1 persists → effHigh=1", () => {
    const input: VerificationScoreInput = {
      v1Breakdown: makeV1Breakdown({ N: 5 }),
      v1HighCount: 3,
      v1MidCount: 2,
      v1LowCount: 1,
      resolvedHigh: 2,
      resolvedMid: 1,
      resolvedLow: 0,
      progressAdjust: 0,
    };
    const result = computeVerificationScore(input);
    // effHigh=1, effMid=1, effLow=1
    // penalty = 10+3+1=14; WDD = 14/5=2.8; qualityRaw = 94-(2.8-2)*4=94-3.2=90.8
    // qualityFloor = 100-1*6 = 94; quality = min(90.8, 94) = 90.8; score = round(90.8) = 91
    expect(result.finalScore).toBe(91);
    expect(result.grade).toBe("A");
  });
});

// ---------------------------------------------------------------------------
// T05: cant_tell 不计入 resolved，保守入 remaining
// ---------------------------------------------------------------------------

describe("T05: cant_tell 不算 resolved", () => {
  it("resolvedHigh 只计纯 resolved，cant_tell 不减", () => {
    // 假设 H=2，其中 1 个 resolved，1 个 cant_tell
    // resolvedHigh 传 1（业务层已过滤了 cant_tell），effHigh = 2-1 = 1
    const input: VerificationScoreInput = {
      v1Breakdown: makeV1Breakdown({ N: 5 }),
      v1HighCount: 2,
      v1MidCount: 0,
      v1LowCount: 0,
      resolvedHigh: 1, // 只传纯 resolved 的 high 数
      resolvedMid: 0,
      resolvedLow: 0,
      progressAdjust: 0,
    };
    const result = computeVerificationScore(input);
    // effHigh=1
    // qualityFloor = 100-1*6 = 94; WDD = 10/5 = 2; qualityRaw = 94; score = 94
    expect(result.finalScore).toBe(94);
  });
});

// ---------------------------------------------------------------------------
// T07: 评分公式边界：effective counts 全为 0（全 resolved）→ score=100
// ---------------------------------------------------------------------------

describe("T07: 全 resolved 边界", () => {
  it("全解决 → score=100/A", () => {
    const input: VerificationScoreInput = {
      v1Breakdown: makeV1Breakdown({ N: 5, completenessPenalty: 0 }),
      v1HighCount: 5,
      v1MidCount: 3,
      v1LowCount: 2,
      resolvedHigh: 5,
      resolvedMid: 3,
      resolvedLow: 2,
      progressAdjust: 0,
    };
    const result = computeVerificationScore(input);
    expect(result.finalScore).toBe(100);
    expect(result.grade).toBe("A");
  });
});

// ---------------------------------------------------------------------------
// T08: force_full_review=true 时不进验证模式（这在 worker 层做的，这里只测 score 函数本身）
// T10: v1 N=0 边界（score_breakdown 里 N=1 densityDisabled）→ v2 也用 N=1
// ---------------------------------------------------------------------------

describe("T10: v1 N=0 (densityDisabled) 边界", () => {
  it("v1 breakdown.N=1 (densityDisabled) → computeVerificationScore 也用 N=1", () => {
    const v1Breakdown = makeV1Breakdown({ N: 1 }); // N=1 对应 densityDisabled 场景
    const input: VerificationScoreInput = {
      v1Breakdown,
      v1HighCount: 2,
      v1MidCount: 0,
      v1LowCount: 0,
      resolvedHigh: 1,
      resolvedMid: 0,
      resolvedLow: 0,
      progressAdjust: 0,
    };
    const result = computeVerificationScore(input);
    // effHigh=1, N=1(stored) → scoring uses max(1,3)=3
    // penalty=10; WDD=10/3=3.33; qualityRaw=94-(3.33-2)*4=94-5.33=88.67
    // qualityFloor=94; quality=88.67; score=round(88.67)=89
    expect(result.breakdown.N).toBe(3); // max(1, 3)
    expect(result.finalScore).toBe(89);
  });
});

// ---------------------------------------------------------------------------
// T12: v1 missingFields 反推：completenessPenalty=12 → missingFields=2
// ---------------------------------------------------------------------------

describe("T12: missingFields 反推", () => {
  it("completenessPenalty=12 → missingFields=2 → 正确扣分", () => {
    const v1Breakdown = makeV1Breakdown({ N: 5, completenessPenalty: 12 });
    const input: VerificationScoreInput = {
      v1Breakdown,
      v1HighCount: 0,
      v1MidCount: 0,
      v1LowCount: 0,
      resolvedHigh: 0,
      resolvedMid: 0,
      resolvedLow: 0,
      progressAdjust: 0,
    };
    const result = computeVerificationScore(input);
    // missingFields = round(12/6) = 2
    // completenessPenalty = 2*6 = 12
    expect(result.breakdown.completenessPenalty).toBe(12);
    // WDD=0 → quality=100; score = 100 - 12 = 88
    expect(result.finalScore).toBe(88);
    expect(result.grade).toBe("B");
  });
});

// ---------------------------------------------------------------------------
// progressAdjust clamp 测试
// ---------------------------------------------------------------------------

describe("progressAdjust clamp", () => {
  it("progressAdjust=+5 → adjust=+5", () => {
    const input: VerificationScoreInput = {
      v1Breakdown: makeV1Breakdown({ N: 5 }),
      v1HighCount: 0,
      v1MidCount: 0,
      v1LowCount: 0,
      resolvedHigh: 0,
      resolvedMid: 0,
      resolvedLow: 0,
      progressAdjust: 5,
    };
    const result = computeVerificationScore(input);
    expect(result.breakdown.adjust).toBe(5);
    expect(result.finalScore).toBe(100); // 100+5 clamped to 100
  });

  it("effHigh 不能为负（clamp at 0）", () => {
    const input: VerificationScoreInput = {
      v1Breakdown: makeV1Breakdown({ N: 5 }),
      v1HighCount: 2,
      v1MidCount: 0,
      v1LowCount: 0,
      resolvedHigh: 5, // 超过 v1HighCount，clamp to 0
      resolvedMid: 0,
      resolvedLow: 0,
      progressAdjust: 0,
    };
    const result = computeVerificationScore(input);
    // effHigh = max(0, 2-5) = 0
    expect(result.finalScore).toBe(100);
  });
});
