// lib/domain/pipeline.ts
//
// P5 简化(2026-05-04):产品方向定型为"D0 全文 LLM 综述给售前看",字典化的
// D2/D3/D4/D5/D6/D7/D10 detector 跟 D0 输出大量重叠 → 一并砍掉,只留:
//   - D1 数值一致性 (规则强项,LLM 算数不准,保留)
//   - D0 全文综述 (Layer 2 主舞台)
//
// applyRewrites 仍保留: D1 issue 也需要 LLM 给"具体改写建议"(数值矛盾改成什么)。
import { extractDocument } from "./extractor";
import { detectD1NumericConsistency } from "./detectors/d1_numericConsistency";
import { aggregateReport } from "./aggregator";
import { applyRewrites } from "./rewriter";
import { runD0HolisticReview, type HolisticReviewReport } from "./detectors/d0_holisticReview";
import type { LLMClient, LLMVisionImage } from "@/lib/platform/llm";
import type { DetectionReport, Issue } from "./types";

export interface PipelineResult {
  report: DetectionReport;
  /** P5 Phase A: D0 综述报告 (Layer 2),失败/跳过时为 null */
  holisticReport: HolisticReviewReport | null;
}

export interface PipelineFullOptions {
  /** P5 Phase A 多模态: docx 抽出的图片 (按出现顺序),传给 D0 让 vision LLM 看图 */
  images?: LLMVisionImage[];
  /** P5 Phase A 多模态: 带 [图片N] 占位的文本 (跟 images 同源),给 D0 用以维持图文位置关系 */
  textWithImageMarkers?: string;
}

/**
 * 端到端检测流水线(spec §2.2 简化版)。
 *   rawText → extract → D1 数值规则 → aggregate → rewrite → D0 综述 → DetectionReport
 *
 * 共享 helper:供 app/api/detect/route.ts 与 scripts/runRegression.ts 共用。
 */
export async function runDetectionPipeline(
  rawText: string,
  llm: LLMClient,
): Promise<DetectionReport> {
  const r = await runDetectionPipelineFull(rawText, llm);
  return r.report;
}

/**
 * 含 D0 综述的完整 pipeline。
 *   - Layer 1: D1 数值一致性 (唯一保留的规则 detector,LLM 算数不准)
 *   - Layer 2: D0 全文综述 (主舞台,产品定位)
 *
 * D0 失败/跳过 → holisticReport=null,主 report 不受影响。
 */
export async function runDetectionPipelineFull(
  rawText: string,
  llm: LLMClient,
  multimodalOpts?: PipelineFullOptions,
): Promise<PipelineResult> {
  const t0 = Date.now();

  // Stage 1: 抽取需求 (extractor 仍 LLM 一次,把 docx 拆成结构化 requirements)
  const extracted = await extractDocument(rawText, llm);
  let llmCalls = 1;

  // Stage 2: D1 数值一致性 (唯一规则 detector)
  const d1Issues: Issue[] = extracted.requirements.flatMap((r) => detectD1NumericConsistency(r));

  // Stage 3: 聚合
  const report = aggregateReport(extracted, d1Issues, {
    llm_calls: llmCalls,
    elapsed_ms: Date.now() - t0,
  });

  // Stage 4+5: 改写填空 (D1 数值矛盾) 与 D0 综述并行跑 — 两者互不依赖
  // applyRewrites: 给 D1 issue 生成 LLM 改写建议
  // runD0HolisticReview: Layer 2 主舞台,多模态附图
  // 用 Promise.allSettled 让单个失败不拖垮另一方
  const d0Text = multimodalOpts?.textWithImageMarkers ?? rawText;
  const [rewriteSettled, d0Settled] = await Promise.allSettled([
    applyRewrites(report, llm),
    runD0HolisticReview(
      d0Text,
      d1Issues,
      report.project_name,
      llm,
      multimodalOpts?.images,
    ),
  ]);

  if (rewriteSettled.status === "rejected") {
    console.error("[pipeline] applyRewrites failed (non-fatal):", rewriteSettled.reason);
  }

  const holisticReport =
    d0Settled.status === "fulfilled" ? d0Settled.value : null;
  if (d0Settled.status === "rejected") {
    console.error("[pipeline] runD0HolisticReview failed (non-fatal):", d0Settled.reason);
  }
  if (holisticReport) {
    report.meta.llm_calls += 1;
  }

  return { report, holisticReport };
}
