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

  // Stage 3: D0 全文综述 (核心步骤, 失败会让整个 run failed)
  // 加 retry 1 次容错 transient 失败 (LLM 限流 / timeout / 503)
  // 仍失败则 throw 出整个 pipeline → worker 接到 → status=failed + error_message
  // 不再用 meta.d0_error + completed 模式 (避免"AI 觉得文档完美"假阴性误导)
  const d0Text = multimodalOpts?.textWithImageMarkers ?? rawText;
  const holisticReport = await runD0WithRetry(
    d0Text,
    report.project_name,
    llm,
    multimodalOpts?.images,
  );

  if (holisticReport) {
    report.meta.llm_calls += 1;
  }

  return { report, holisticReport };
}

/**
 * D0 调用 + 1 次重试包装。
 *   - runD0HolisticReview 返回 null (text < 50 合法降级) → tryD0 返回 null
 *   - runD0HolisticReview throw (LLM 错误等) → 等 500ms 重试 1 次
 *   - 仍 throw → 把 lastError throw 出去, 让 pipeline 整体 reject, worker 标 failed
 */
async function runD0WithRetry(
  fullText: string,
  projectName: string,
  llm: LLMClient,
  images?: LLMVisionImage[],
): Promise<HolisticReviewReport | null> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await runD0HolisticReview(fullText, [], projectName, llm, images);
    } catch (e) {
      lastError = e as Error;
      // eslint-disable-next-line no-console
      console.warn(
        `[pipeline] D0 attempt ${attempt + 1}/2 failed: ${lastError.message}`,
      );
      // 重试前等 500ms 避免连续撞限流
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  }
  // 都失败了, throw 让 pipeline 整体 reject
  throw new Error(
    `AI 综合审稿生成失败 (重试 1 次): ${lastError?.message ?? "unknown"}`,
  );
}
