// lib/domain/detectors/index.ts
//
// P5 简化(2026-05-04):D2/D3/D4/D5/D6/D7/D10 + 字典化基础设施全砍。
// 现在只保留:
//   - D1 数值一致性 (规则强项,LLM 算数不准)
//   - D0 全文综述 (Layer 2 主舞台,见 d0_holisticReview.ts)
//
// pipeline.ts 直接 import detectD1NumericConsistency / runD0HolisticReview,
// 此文件只重新导出方便外部 (tests / scripts) 引用。

export { detectD1NumericConsistency } from "./d1_numericConsistency";
export { runD0HolisticReview, type HolisticReviewReport } from "./d0_holisticReview";
