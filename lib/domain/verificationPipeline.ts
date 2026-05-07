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
  user_id: string;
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
 * S1 安全: 每步校验 user_id，防止跨用户数据泄露。
 */
async function walkChain(startRunId: string, userId: string): Promise<RunChainRow[]> {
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
        user_id: true,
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

    // S1: 跨用户数据泄露防御 — user_id 不匹配时立即停止追溯
    if (row.user_id !== userId) {
      console.warn(
        `[verificationPipeline] walkChain: run=${currentId} user_id mismatch (expected ${userId}, got ${row.user_id}), stopping`,
      );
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
 *
 * D1: 对旧版 DB 数据做防御性校验，避免 TypeError 被 catch 静默降级。
 */
function flattenHolisticIssues(holisticReport: HolisticReviewReport): PendingIssue[] {
  if (!holisticReport || !Array.isArray(holisticReport.themes)) {
    console.warn('[verificationPipeline] holistic_report missing/malformed themes array');
    return [];
  }
  const result: PendingIssue[] = [];
  for (let ti = 0; ti < holisticReport.themes.length; ti++) {
    const theme = holisticReport.themes[ti];
    if (!theme || !Array.isArray(theme.items)) continue; // 防 items 缺失
    for (let ii = 0; ii < theme.items.length; ii++) {
      const item = theme.items[ii];
      if (!item || typeof item.title !== "string") continue; // 防 item 异常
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
 * @param userId        当前用户 ID（S1: 用于 walkChain 跨用户防护）
 * @returns VerificationPipelineResult
 */
export async function runVerificationPipeline(
  currentRunId: string,
  fullText: string,
  llm: LLMClient,
  userId: string,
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

  const prevChain = await walkChain(currentRow.prev_run_id, userId);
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

  // A3: walkChain 语义升级 —— 找链上"最近一个有 holistic_report 的 run"作 effective baseline。
  //
  // 为什么不直接取末端（v1）？
  //   - 普通 v1:              holistic_report ≠ null  ✓  baseline
  //   - v2 verification:      holistic_report = null   ✗  跳过
  //   - v3 force_full_review: holistic_report ≠ null  ✓  新 baseline（比 v1 更近）
  //   - v4 verification of v3:应当用 v3 而非 v1 作 baseline
  //
  // 向后兼容保证：
  //   没有 force_full_review 的链条上，prevChain[length-1] 就是真 v1，
  //   baselineIdx === length-1，新逻辑等价于旧逻辑。
  const baselineIdx = prevChain.findIndex((r) => r.holistic_report != null);
  if (baselineIdx === -1) {
    console.warn(
      `[detectionWorker] verification mode unavailable for run=${currentRunId} reason=no baseline run with holistic_report in chain, falling back to baseline`,
    );
    return { mode: "fallback", reason: "no baseline run with holistic_report in chain" };
  }
  const baselineRun = prevChain[baselineIdx];

  // ---- Step 3: 展开 baseline issues ----
  const baselineHolisticReport = baselineRun.holistic_report as unknown as HolisticReviewReport;
  const baselineAllIssues = flattenHolisticIssues(baselineHolisticReport);

  // S3: pendingIssues 为空
  if (baselineAllIssues.length === 0) {
    console.warn(
      `[detectionWorker] verification mode unavailable for run=${currentRunId} reason=v1 has 0 issues, falling back to baseline`,
    );
    return { mode: "fallback", reason: "v1 has 0 issues" };
  }

  // ---- Step 4: 累积 cumulativeResolved（baseline 之前的 verification 版本已 resolved 的 issueRef） ----
  //
  // A3: 范围缩窄 —— 只累加 prevChain[0..baselineIdx-1] 的 verification_report.resolved。
  //   理由：baselineIdx 之后的 run 是针对更早 baseline 的 verification，与当前 baseline 无关。
  //
  //   示例：v1(baseline) → v2(verif) → v3(force_full=新baseline) → v4(verif of v3)
  //     prevChain for v4 = [v3, v2, v1]，baselineIdx = 0（v3 有 holistic_report）
  //     cumulativeResolved 范围 = prevChain[0..(-1)] = 空（v3 本身就是 baseline，没有"之前的 verif"）
  //     v4 只用 v3 的 issues 做 pending，不会混入 v2 针对 v1 的 resolved 集合 ✓
  //
  //   向后兼容：没有 force_full_review 时 baselineIdx = chain.length-1，
  //     范围 = prevChain[0..length-2]，等价于旧的 for i < length-1 逻辑 ✓
  const cumulativeResolved = new Set<string>();

  for (let i = 0; i < baselineIdx; i++) {
    // prevChain[i] 是 baseline 之前的中间版本（verification run）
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
  const pendingIssues: PendingIssue[] = baselineAllIssues.filter(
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
  // 从 baselineRun 读取 score_breakdown + issue counts
  const baselineBreakdown = baselineRun.score_breakdown as unknown as ScoreBreakdown | null;

  if (!baselineBreakdown) {
    // baseline 没有评分（非常旧的数据），无法做相对评分，降级
    console.warn(
      `[detectionWorker] verification mode unavailable for run=${currentRunId} reason=v1 has no score_breakdown, falling back to baseline`,
    );
    return { mode: "fallback", reason: "v1 has no score_breakdown" };
  }

  // 解析 baseline issue counts
  // 优先用 baselineRun 的 high_count/mid_count/low_count 列（扁平 meta 字段）
  // 这些在 worker Step 8 落库时已写，更可靠
  const baselineHighCount = baselineRun.high_count ?? 0;
  const baselineMidCount = baselineRun.mid_count ?? 0;
  const baselineLowCount = baselineRun.low_count ?? 0;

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
    v1Breakdown: baselineBreakdown,
    v1HighCount: baselineHighCount,
    v1MidCount: baselineMidCount,
    v1LowCount: baselineLowCount,
    resolvedHigh,
    resolvedMid,
    resolvedLow,
    progressAdjust: verificationReport.progressAdjust ?? 0,
  });

  // ---- Step 8: adoption_rate（Q5：要填，不要 null）----
  // 🟡 #3: 与 baseline 模式 computeAdoptionRate(prev, new) 口径对齐
  //   语义: "链头 baseline 总 issue 中, 截至本版累计已解决的比例"
  //   公式: (cumulativeResolved.size + verificationReport.resolvedCount) / baselineAllIssues.length
  //   ─────────────────────────────────────────────────────────────────────
  //   旧公式: resolvedCount / pendingIssues.length
  //     问题: v3+ 时分母被 cumulativeResolved 缩小, 数值偏高且不单调
  //     例: baseline 10 issue, v2 解 5 (rate 50%), v3 又解 2
  //         旧: 2 / (10-5) = 40%(竟比 v2 低)
  //         新: (5+2) / 10 = 70%(单调递增, 与 baseline 模式一致)
  const totalResolved = cumulativeResolved.size + verificationReport.resolvedCount;
  const adoptionRate = baselineAllIssues.length > 0
    ? totalResolved / baselineAllIssues.length
    : null;

  return {
    mode: "verification",
    verificationReport,
    scoreBreakdown,
    adoptionRate,
  };
}
