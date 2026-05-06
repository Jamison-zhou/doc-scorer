/**
 * lib/domain/verificationPipeline.ts
 *
 * 验证模式 pipeline：
 *   1. 沿 prev_run_id 链追溯到 v1 基线 run（walkChain，含环检测）
 *   2. 从 v1 holistic_report 展开所有 issues（flattenHolisticIssues）
 *   3. 计算 cumulativeResolved（v2...vN-1 中已 resolved 的 issueRef）
 *   4. 得到 pendingIssues（v1 issues 中尚未 resolved 的部分）
 *   5. 调用 runD0VerificationReview（单次 LLM）
 *   6. 调用 computeVerificationScore 得出评分
 *
 * 降级规则（S3）：
 *   以下任一情况 → 返回 { mode: "fallback" }（调用方走 baseline 模式）：
 *     - prevRun.status !== "completed"
 *     - prevRun.holistic_report === null
 *     - v1 holistic_report 为 null（沿链到底也没 baseline issues）
 *     - pendingIssues 为空（v1 全 0 issues，没东西可验证）
 *
 * 格式异常降级（S4）：
 *   LLM 返回格式异常（runD0VerificationReview throw）→ 返回 { mode: "fallback" }
 *
 * 设计文档: .review-log/20260506_verification_mode_design.md §3.2 / §6 / S2 / S3
 */

import { db } from "@/lib/platform/db";
import type { LLMClient } from "@/lib/platform/llm";
import type { HolisticReviewReport } from "./detectors/d0_holisticReview";
import type { VerificationReport, PendingIssue } from "./verificationTypes";
import { runD0VerificationReview } from "./detectors/d0_verificationReview";
import { computeVerificationScore } from "./scoring";
import type { ScoreBreakdown } from "./scoring";

// ---------------------------------------------------------------------------
// Internal DB row types (minimal projections)
// ---------------------------------------------------------------------------

interface RunChainRow {
  id: string;
  status: string;
  prev_run_id: string | null;
  holistic_report: unknown;
  verification_report: unknown;
  score_breakdown: unknown;
  high_count: number | null;
  mid_count: number | null;
  low_count: number | null;
}

// ---------------------------------------------------------------------------
// Chain traversal (S2: Set<string> visited — 防环)
// ---------------------------------------------------------------------------

/**
 * 沿 prev_run_id 链从 startRunId 一路追到 v1（末端 = 没有 prev_run_id 的那个）。
 * 返回 [startRun, ..., v1]（含 startRun 本身，顺序从新到旧）。
 *
 * S2: 用 visited Set 防止 prev_run_id 形成环导致死循环。
 */
async function walkChain(startRunId: string): Promise<RunChainRow[]> {
  const chain: RunChainRow[] = [];
  const visited = new Set<string>(); // S2: 环检测

  let currentId: string | null = startRunId;

  while (currentId) {
    if (visited.has(currentId)) {
      console.warn(
        `[verificationPipeline] walkChain 检测到环: run=${currentId} 已在链上，停止追溯`,
      );
      break;
    }
    visited.add(currentId);

    const row: RunChainRow | null = await db.detectionRun.findUnique({
      where: { id: currentId },
      select: {
        id: true,
        status: true,
        prev_run_id: true,
        holistic_report: true,
        verification_report: true,
        score_breakdown: true,
        high_count: true,
        mid_count: true,
        low_count: true,
      },
    });

    if (!row) {
      console.warn(`[verificationPipeline] walkChain: run=${currentId} 不存在，停止追溯`);
      break;
    }

    chain.push(row as RunChainRow);
    currentId = row.prev_run_id;
  }

  return chain;
}

// ---------------------------------------------------------------------------
// Flatten v1 holistic_report → PendingIssue[]
// ---------------------------------------------------------------------------

/**
 * 从 v1 holistic_report 展开所有 item → PendingIssue[]。
 * issueRef 格式: "{themeIndex}_{itemIndex}"（从 0 开始）。
 */
function flattenHolisticIssues(holisticReport: HolisticReviewReport): PendingIssue[] {
  const result: PendingIssue[] = [];
  for (let ti = 0; ti < holisticReport.themes.length; ti++) {
    const theme = holisticReport.themes[ti];
    for (let ii = 0; ii < theme.items.length; ii++) {
      const item = theme.items[ii];
      result.push({
        issueRef: `${ti}_${ii}`,
        issueTitle: item.title,
        severity: item.severity ?? "low",
      });
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Main pipeline result type
// ---------------------------------------------------------------------------

export type VerificationPipelineResult =
  | {
      mode: "verification";
      verificationReport: VerificationReport;
      scoreBreakdown: ScoreBreakdown;
      adoptionRate: number | null;
    }
  | { mode: "fallback"; reason: string };

// ---------------------------------------------------------------------------
// Main exported function
// ---------------------------------------------------------------------------

/**
 * 运行验证模式 pipeline。
 *
 * @param currentRunId  当前 run 的 ID（已是 verification 模式确认）
 * @param fullText      当前版本文档全文
 * @param llm           LLM client（已 bindLLMToRun 包装）
 * @returns VerificationPipelineResult
 */
export async function runVerificationPipeline(
  currentRunId: string,
  fullText: string,
  llm: LLMClient,
): Promise<VerificationPipelineResult> {
  // ---- Step 1: 沿链追溯 ----
  // chain[0] = current run, chain[last] = v1
  // 注意：这里我们从 current run 的 prev_run_id 开始追，
  // 因为 current run 还没完成，链上的中间 run 才是计算 cumulativeResolved 的依据
  const currentRow = await db.detectionRun.findUnique({
    where: { id: currentRunId },
    select: { prev_run_id: true },
  });

  if (!currentRow?.prev_run_id) {
    return { mode: "fallback", reason: "no prev_run_id" };
  }

  const prevChain = await walkChain(currentRow.prev_run_id);
  // prevChain[0] = prevRun（直接前序），prevChain[last] = v1

  if (prevChain.length === 0) {
    return { mode: "fallback", reason: "prev run not found" };
  }

  const prevRun = prevChain[0];

  // ---- Step 2: S3 降级检测 ----

  // S3: prevRun.status !== "completed"
  if (prevRun.status !== "completed") {
    console.warn(
      `[detectionWorker] verification mode unavailable for run=${currentRunId} reason=prevRun.status=${prevRun.status}, falling back to baseline`,
    );
    return { mode: "fallback", reason: `prevRun.status=${prevRun.status}` };
  }

  // v1 = 链的末端
  const v1Run = prevChain[prevChain.length - 1];

  // S3: v1 没有 holistic_report
  if (!v1Run.holistic_report) {
    console.warn(
      `[detectionWorker] verification mode unavailable for run=${currentRunId} reason=v1 holistic_report is null, falling back to baseline`,
    );
    return { mode: "fallback", reason: "v1 holistic_report is null" };
  }

  // S3: prevRun 本身（作为直接前序）也需要 holistic_report 或 verification_report，
  //     但更关键的是 v1 有 holistic_report（已检）

  // ---- Step 3: 展开 v1 issues ----
  const v1HolisticReport = v1Run.holistic_report as unknown as HolisticReviewReport;
  const v1AllIssues = flattenHolisticIssues(v1HolisticReport);

  // S3: pendingIssues 为空
  if (v1AllIssues.length === 0) {
    console.warn(
      `[detectionWorker] verification mode unavailable for run=${currentRunId} reason=v1 has 0 issues, falling back to baseline`,
    );
    return { mode: "fallback", reason: "v1 has 0 issues" };
  }

  // ---- Step 4: 累积 cumulativeResolved（中间版本已 resolved 的 issueRef） ----
  // prevChain[0] = 直接前序 run，prevChain[1..end] = 更早的版本
  // 注意：v1 本身不计入（它没有 verification_report），其他中间 run 都计入
  const cumulativeResolved = new Set<string>();

  // prevChain[0] 是直接前序（可能是 v2、v3 等），需要把它到 v2 之间所有 verification_report 里
  // resolved 的 issueRef 都加进去，但不包括 v1（chain 末端）
  for (let i = 0; i < prevChain.length - 1; i++) {
    // prevChain[i] 是中间版本（v(N-1)...v2），不是 v1
    const midRun = prevChain[i];
    if (midRun.verification_report) {
      const vr = midRun.verification_report as unknown as VerificationReport;
      if (Array.isArray(vr.issues)) {
        for (const issue of vr.issues) {
          if (issue.status === "resolved") {
            cumulativeResolved.add(issue.issueRef);
          }
        }
      }
    }
  }

  // ---- Step 5: 计算 pendingIssues ----
  const pendingIssues: PendingIssue[] = v1AllIssues.filter(
    (i) => !cumulativeResolved.has(i.issueRef),
  );

  // S3: 经中间版本消除后 pendingIssues 为空
  if (pendingIssues.length === 0) {
    console.warn(
      `[detectionWorker] verification mode unavailable for run=${currentRunId} reason=all v1 issues already resolved in previous versions, falling back to baseline`,
    );
    return { mode: "fallback", reason: "all v1 issues already resolved" };
  }

  // ---- Step 6: 调用 LLM 验证 ----
  let verificationReport: VerificationReport;
  try {
    verificationReport = await runD0VerificationReview(fullText, pendingIssues, llm);
  } catch (e) {
    // S4: 格式异常降级到 baseline
    console.warn(
      `[detectionWorker] verification mode unavailable for run=${currentRunId} reason=LLM format error: ${(e as Error).message}, falling back to baseline`,
    );
    return { mode: "fallback", reason: `LLM format error: ${(e as Error).message}` };
  }

  // ---- Step 7: 评分计算 ----
  // 从 v1 run 读取 score_breakdown + issue counts
  const v1Breakdown = v1Run.score_breakdown as unknown as ScoreBreakdown | null;

  if (!v1Breakdown) {
    // v1 没有评分（非常旧的数据），无法做相对评分，降级
    console.warn(
      `[detectionWorker] verification mode unavailable for run=${currentRunId} reason=v1 has no score_breakdown, falling back to baseline`,
    );
    return { mode: "fallback", reason: "v1 has no score_breakdown" };
  }

  // 解析 v1 issue counts
  // 优先用 v1Run 的 high_count/mid_count/low_count 列（扁平 meta 字段）
  // 这些在 worker Step 8 落库时已写，更可靠
  const v1HighCount = v1Run.high_count ?? 0;
  const v1MidCount = v1Run.mid_count ?? 0;
  const v1LowCount = v1Run.low_count ?? 0;

  const resolvedHigh = verificationReport.issues.filter(
    (i) => i.status === "resolved" && i.severity === "high",
  ).length;
  const resolvedMid = verificationReport.issues.filter(
    (i) => i.status === "resolved" && i.severity === "mid",
  ).length;
  const resolvedLow = verificationReport.issues.filter(
    (i) => i.status === "resolved" && i.severity === "low",
  ).length;

  const scoreBreakdown = computeVerificationScore({
    v1Breakdown,
    v1HighCount,
    v1MidCount,
    v1LowCount,
    resolvedHigh,
    resolvedMid,
    resolvedLow,
    progressAdjust: verificationReport.progressAdjust ?? 0,
  });

  // ---- Step 8: adoption_rate（Q5：要填，不要 null）----
  // 公式: resolvedCount / pendingIssues.length（如果 pendingIssues 为空则 null，但上面已排除）
  const adoptionRate = pendingIssues.length > 0
    ? verificationReport.resolvedCount / pendingIssues.length
    : null;

  return {
    mode: "verification",
    verificationReport,
    scoreBreakdown,
    adoptionRate,
  };
}
