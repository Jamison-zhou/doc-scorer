// lib/domain/pipeline.ts
import { extractDocument } from "./extractor";
import { runCodeDetectors, runLLMDetectors, loadDictsFromConfigStore } from "./detectors";
import type { CodeDetectorDicts } from "./detectors";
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
 * 端到端检测流水线(spec §2.2)。
 *   rawText → extract → 代码 detectors + D3 → aggregate → rewrite → DetectionReport
 *
 * 共享 helper:供 app/api/detect/route.ts 与 scripts/runRegression.ts 共用。
 *
 * @param dicts 可选。不传则从 configStore 加载(生产路径);传则用 fixture(测试路径)。
 */
export async function runDetectionPipeline(
  rawText: string,
  llm: LLMClient,
  dicts?: CodeDetectorDicts
): Promise<DetectionReport> {
  const r = await runDetectionPipelineFull(rawText, llm, dicts);
  return r.report;
}

/**
 * 含 D0 综述的完整 pipeline (P5 Phase A 三层架构)
 *   - Layer 1 (D1~D10) 跑出 issue 列表 (规则/LLM 细粒度)
 *   - Layer 2 (D0) 拿全文 + Layer 1 issues 综合写"专家审稿报告"
 *   - 返回 { report, holisticReport },上游 (worker) 分别落 detection_report 和 holistic_report
 *
 * D0 失败/跳过 → holisticReport=null,主 report 不受影响
 */
export async function runDetectionPipelineFull(
  rawText: string,
  llm: LLMClient,
  dicts?: CodeDetectorDicts,
  multimodalOpts?: PipelineFullOptions,
): Promise<PipelineResult> {
  const t0 = Date.now();

  const resolvedDicts = dicts ?? (await loadDictsFromConfigStore());

  // Stage 1
  const extracted = await extractDocument(rawText, llm);
  let llmCalls = 1;

  // Stage 2(代码 detector,串行)
  const codeIssues = await runCodeDetectors(extracted.requirements, resolvedDicts);

  // Stage 3(D3 LLM detector,并行)
  const llmIssues = await runLLMDetectors(extracted.requirements, llm);
  llmCalls += extracted.requirements.length;

  // Stage 4(聚合)
  const report = aggregateReport(extracted, [...codeIssues, ...llmIssues], {
    llm_calls: llmCalls,
    elapsed_ms: Date.now() - t0,
  });

  // Stage 5(改写填空)
  await applyRewrites(report, llm);

  // Stage 6(D0 综述,Layer 2) — 拿 Layer 1 全部 issue + 全文综合,P5 多模态附图
  const allLayer1Issues: Issue[] = [
    ...report.global_warnings,
    ...report.requirement_groups.flatMap((g) => g.issues),
  ];
  // 优先用 textWithImageMarkers (含 [图片N] 占位),让 LLM 知道图位置;无则 fallback 到 rawText
  const d0Text = multimodalOpts?.textWithImageMarkers ?? rawText;
  const holisticReport = await runD0HolisticReview(
    d0Text,
    allLayer1Issues,
    report.project_name,
    llm,
    multimodalOpts?.images,
  );
  if (holisticReport) {
    report.meta.llm_calls += 1;
  }

  return { report, holisticReport };
}
