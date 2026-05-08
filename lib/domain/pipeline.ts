// lib/domain/pipeline.ts
//
// 检测 pipeline:只保留 D0 全文综述 (唯一主舞台,AI 通读全文给出所有问题)
import { extractDocument } from "./extractor";
import { aggregateReport } from "./aggregator";
import { runD0HolisticReview, type HolisticReviewReport } from "./detectors/d0_holisticReview";
import type { LLMClient, LLMVisionImage } from "@/lib/platform/llm";
import type { DetectionReport } from "./types";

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
 *   rawText → extract → aggregate → D0 综述 → DetectionReport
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
 *   - D0 全文综述 (唯一主舞台,AI 通读全文给出所有问题)
 *
 * D0 失败/跳过 → holisticReport=null,主 report 不受影响。
 */
export async function runDetectionPipelineFull(
  rawText: string,
  llm: LLMClient,
  multimodalOpts?: PipelineFullOptions,
): Promise<PipelineResult> {
  const t0 = Date.now();

  // Stage 1: 抽取需求结构 (LLM 把 docx 拆成结构化 requirements)
  const extracted = await extractDocument(rawText, llm);
  const llmCalls = 1;

  // Stage 2: 聚合 (issues 为空,D0 综述是唯一问题来源)
  const report = aggregateReport(extracted, [], {
    llm_calls: llmCalls,
    elapsed_ms: Date.now() - t0,
  });

  // Stage 3: D0 全文综述
  const d0Text = multimodalOpts?.textWithImageMarkers ?? rawText;
  const d0Settled = await Promise.allSettled([
    runD0HolisticReview(
      d0Text,
      [],
      report.project_name,
      llm,
      multimodalOpts?.images,
    ),
  ]);

  const holisticReport =
    d0Settled[0].status === "fulfilled" ? d0Settled[0].value : null;
  if (d0Settled[0].status === "rejected") {
    // D0 LLM 调用 / parse / sanitize 任意 throw 都到这里
    // 写到 report.meta.d0_error 让 UI 显示警告 + 运维能定位
    // 否则会出现"AI 觉得文档无问题"的假阴性误导 (issues=0 但实际是 D0 失败)
    const reason = d0Settled[0].reason;
    const msg =
      reason instanceof Error ? reason.message : String(reason);
    console.error("[pipeline] runD0HolisticReview failed:", msg);
    (report.meta as Record<string, unknown>).d0_error = msg.slice(0, 500);
  }
  if (holisticReport) {
    report.meta.llm_calls += 1;
  } else if (d0Settled[0].status === "fulfilled" && d0Settled[0].value === null) {
    // 文本太短被合法跳过的情况 (文本 < 50 字符), 标记 skipped 让 UI 不显示警告
    (report.meta as Record<string, unknown>).d0_skipped = "text-too-short";
  }

  return { report, holisticReport };
}
