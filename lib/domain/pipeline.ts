// lib/domain/pipeline.ts
import { extractDocument } from "./extractor";
import { runCodeDetectors, runLLMDetectors, loadDictsFromConfigStore } from "./detectors";
import type { CodeDetectorDicts } from "./detectors";
import { aggregateReport } from "./aggregator";
import { applyRewrites } from "./rewriter";
import type { LLMClient } from "@/lib/platform/llm";
import type { DetectionReport } from "./types";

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

  // Stage 4(聚合)——P1 aggregateReport 签名为 (doc, issues, meta)，meta 必传
  const report = aggregateReport(extracted, [...codeIssues, ...llmIssues], {
    llm_calls: llmCalls,
    elapsed_ms: Date.now() - t0,
  });

  // Stage 5(改写填空)——applyRewrites 内部 += report.meta.llm_calls 与 elapsed_ms
  await applyRewrites(report, llm);
  return report;
}
