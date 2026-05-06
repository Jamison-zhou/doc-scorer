/**
 * 纯函数评分模块 — 加权缺陷密度（WDD）评分
 *
 * 对应 spec: .review-log/2026-05-05_scoring_redesign_design.md §4.2 / 附录 A
 *
 * 无外部依赖：不 import db / detector / next.js / react。
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ScoreInput {
  /** D0 themes flatMap items.filter(severity=high).length */
  high: number;
  mid: number;
  low: number;
  /** D0 themes 中 "需求 N: ..." 的数量, 至少 0 */
  N: number;
  /** completeness_gaps.filter(f => REQUIRED_FIELDS.includes(f)).length */
  missingFields: number;
  /** D0 adjustment 字段, 缺失/非整数 → 0 */
  llmAdjust: number;
}

export interface ScoreBreakdown {
  finalScore: number;          // 0-100, 已四舍五入
  grade: "A" | "B" | "C" | "D";
  breakdown: {
    WDD: number;               // 加权缺陷密度, 1 位小数
    penalty: number;           // high*10 + mid*3 + low*1
    N: number;                 // 实际用的需求数 (N=0→1; N≥1→max(N,3))
    qualityRaw: number;        // mapWDD 输出, 未应用地板
    qualityFloor: number;      // 高严重度地板
    quality: number;           // min(qualityRaw, qualityFloor)
    completenessPenalty: number; // missingFields × 6
    adjust: number;            // clamped LLM adjustment
    densityDisabled: boolean;  // N=0 fallback flag
  };
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(w: number): number {
  return Math.round(w * 10) / 10;
}

// ---------------------------------------------------------------------------
// Exported pure functions
// ---------------------------------------------------------------------------

/**
 * 分段线性映射：加权缺陷密度 → 质量原始分
 *
 * w ≤ 2  → 100 - w*3          (0→100, 2→94)
 * w ≤ 8  → 94 - (w-2)*4       (8→70)
 * w > 8  → max(0, 70-(w-8)*3) (15→49, 22→28, 30→4, 36→0 边缘)
 *
 * 后段斜率 5→3 (2026-05-06): 真实 docx 跑出 WDD=36 → 0/D 触底,
 * UX 失去梯度。改成 3 后灾难文档保留差异 (WDD=36 给 ~0, WDD=22 给 28),
 * 仍然 D 级 (<60) 但用户能看到"很差"和"极差"的区别。
 */
export function mapWDD(w: number): number {
  if (w <= 2) return 100 - w * 3;
  if (w <= 8) return 94 - (w - 2) * 4;
  return Math.max(0, 70 - (w - 8) * 3);
}

/**
 * 分数 → 等级
 */
export function scoreToGrade(score: number): "A" | "B" | "C" | "D" {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  return "D";
}

/**
 * 主评分函数 — 按 spec §4.2 公式实现
 */
export function computeScore(i: ScoreInput): ScoreBreakdown {
  // 处理 llmAdjust 非数字 → 0
  const rawAdjust = typeof i.llmAdjust === "number" && !isNaN(i.llmAdjust)
    ? i.llmAdjust
    : 0;

  // Step 1: 加权缺陷密度
  const penalty = i.high * 10 + i.mid * 3 + i.low * 1;
  const densityDisabled = i.N === 0;
  // N=0 (未识别到需求) → 最严格兜底 N=1
  // N=1/2 (少量需求) → 分母最小取 3，防止单需求文档因极端 WDD 归零
  // N≥3 → 直接使用实际值
  const N = densityDisabled ? 1 : Math.max(i.N, 3);
  const WDD = penalty / N;

  // Step 2: 分段线性映射
  const qualityRaw = mapWDD(WDD);

  // Step 3: 高严重度地板 (防 high 被密度稀释)
  const qualityFloor = Math.max(0, 100 - i.high * 6);
  const quality = Math.min(qualityRaw, qualityFloor);

  // Step 4: 累扣完整度
  const completenessPenalty = i.missingFields * 6;

  // Step 5: LLM 微调 ±5
  const adjust = clamp(rawAdjust, -5, 5);

  // Step 6: 最终分
  const finalScore = Math.round(clamp(quality - completenessPenalty + adjust, 0, 100));

  // Step 7: 等级
  const grade = scoreToGrade(finalScore);

  return {
    finalScore,
    grade,
    breakdown: {
      WDD: round1(WDD),
      penalty,
      N,
      qualityRaw,
      qualityFloor,
      quality,
      completenessPenalty,
      adjust,
      densityDisabled,
    },
  };
}
