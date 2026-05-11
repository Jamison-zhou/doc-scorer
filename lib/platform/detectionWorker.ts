/**
 * lib/platform/detectionWorker.ts
 *
 * Detection job 处理函数(P3 Task 11 — plan 中的 Task 12 "Worker handler")。
 *
 * 职责
 * ----
 * 单 job 全流程编排:
 *   1. DB.status: queued → running(更新 started_at)
 *   2. storage.read 拿 docx/pdf/txt buffer
 *   3. parseDocument 抽文本(P1)
 *   4. createLLMFromActiveConfig / 测试 llmFactory 拿基础 LLM client
 *   5. bindLLMToRun 包装 LLM client:
 *      - 每次 call 前 await llmTokenBucket.consume(1) 全局限流(spec §1.3)
 *      - call 完成后写一行 LLMCallTrace(spec §4.2),关联 run_id
 *      - traceContext 自动注入 runId,避免业务层重复传
 *   6. runDetectionPipeline(parsed.text, llm) 调 P2 流水线
 *   7. 聚合 LLMCallTrace 拿 token 总用量
 *   8. DB.status: running → completed,写报告 + 扁平 meta 字段(severity_counts /
 *      total_issues / llm_calls / total_tokens_*)
 *
 * 失败路径(任意 step throw):
 *   - 区分阶段(parse / pipeline)便于运维定位
 *   - DB.status → failed + error_message + completed_at
 *   - notifyAdmin('error', ...) 触发通知
 *   - 不重新 throw — queue 框架的 onError 只是 fallback,handler 自己负责状态机闭环
 *
 * 设计要点
 * --------
 * - llmFactory option 是测试 seam:单测注入 MockLLMClient,生产走 createLLMFromActiveConfig
 * - bindLLMToRun 通过 wrapper 模式集成 token bucket,**不修改 llm.ts**(P1 接口稳定)
 * - LLMCallTrace 写入失败不影响主流程(运维 trace 不能反向阻断业务)
 * - bucketSkip option:测试可以注入 noop bucket 跳过限流(MockLLMClient 不需要限流)
 *
 * 与 plan 的对应
 * --------------
 * Plan §Task 12 Step 2 蓝图为基底,补充:
 *   - llmTokenBucket.consume() 集成(plan 标注在 rateLimit.ts 注释要求 worker 调,
 *     最优放置点为 bindLLMToRun wrapper — 每次 LLM call 都过限流闸)
 *   - tokenBucket option 为测试用 seam(等价 llmFactory 的设计)
 */

import { db } from "./db";
import { getStorage } from "./storage";
import { parseDocument } from "./docParser";
import { runDetectionPipelineFull } from "@/lib/domain/pipeline";
import {
  createLLMFromActiveConfig,
  type LLMClient,
  type LLMCallOptions,
  type LLMCallResult,
} from "./llm";
import type { DetectionJob } from "./queue";
import { notifyAdmin } from "./notifier";
import { llmTokenBucket, type TokenBucket } from "./rateLimit";
import { computeAdoptionRate } from "@/lib/domain/issueDiff";
import { computeScore, type ScoreInput } from "@/lib/domain/scoring";
import type { ScoreBreakdown } from "@/lib/domain/scoring";
import type { DetectionReport } from "@/lib/domain/types";
import type { HolisticReviewReport } from "@/lib/domain/detectors/d0_holisticReview";
import { runVerificationPipeline } from "@/lib/domain/verificationPipeline";
import { sanitizeText, totalRedacted } from "./textSanitizer";

export interface ProcessDetectionJobOptions {
  /**
   * 测试期注入:替代生产环境的 createLLMFromActiveConfig。
   * 不传时走默认路径(从 DB active LLMConfig 读 key)。
   * 单测应该总是传入 MockLLMClient 工厂避免打真 Moonshot API。
   */
  llmFactory?: () => Promise<LLMClient>;
  /**
   * 测试期注入:替代默认全局 llmTokenBucket。
   * 不传走默认进程级单例(spec §1.3 RATE_LIMIT_LLM_PER_MIN)。
   * 单测可注入 noop bucket 避免依赖 fake timer(MockLLMClient 不需要限流)。
   */
  tokenBucket?: TokenBucket;
}

/**
 * 包装基础 LLM client:
 *   - 每次 call 前先 await bucket.consume(1)(全局 LLM 限流)
 *   - traceContext.runId 自动绑本 job
 *   - call 完成后写 LLMCallTrace 行(spec §4.2)
 */
function bindLLMToRun(
  base: LLMClient,
  runId: string,
  bucket: TokenBucket,
): LLMClient {
  return {
    // 透传 supportsVision — 让上层 (worker / detector) 能在调用前判断要不要传 images/textWithImageMarkers
    supportsVision: base.supportsVision,
    async call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>> {
      const stage = opts.traceContext?.stage ?? "unknown";
      const seq = opts.traceContext?.seq ?? null;

      // 1. 限流:LLM 调用前先消费一个 token
      // 超时(>30s 拿不到)由 bucket throw RateLimitTimeoutError —— 让外层 catch 把整个 run 标 failed
      await bucket.consume(1);

      const callStartedAt = Date.now();

      // 2. 实际调用,traceContext.runId 自动绑定
      let result: LLMCallResult<T>;
      try {
        result = await base.call<T>({
          ...opts,
          traceContext: { ...(opts.traceContext ?? { stage: "unknown" }), runId },
        });
      } catch (e) {
        // 调用失败也写 trace 留痕(否则 D0/D1 失败被静默吞掉, 运维盲查)
        // 字段约定:tokens_input/output 写 0, elapsed_ms 写实际等待时间, error 写 message
        try {
          await db.lLMCallTrace.create({
            data: {
              run_id: runId,
              stage,
              seq,
              system_prompt: opts.system,
              user_prompt: opts.user,
              response: "",
              tokens_input: 0,
              tokens_output: 0,
              elapsed_ms: Date.now() - callStartedAt,
              error: (e as Error).message?.slice(0, 500) ?? "unknown",
            },
          });
        } catch (writeErr) {
          // eslint-disable-next-line no-console
          console.error(`[detectionWorker] LLMCallTrace error-trace write failed run=${runId}:`, writeErr);
        }
        // 重新 throw 让上层 catch 决定如何处理 (D0 catch return null, baseline 主流程 throw 让 run failed)
        throw e;
      }

      // 3. 写成功 LLMCallTrace(失败不影响主流程)
      try {
        await db.lLMCallTrace.create({
          data: {
            run_id: runId,
            stage,
            seq,
            system_prompt: opts.system,
            user_prompt: opts.user,
            response: result.text,
            tokens_input: Math.round(result.usage.input),
            tokens_output: Math.round(result.usage.output),
            elapsed_ms: result.elapsed_ms,
          },
        });
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error(`[detectionWorker] LLMCallTrace write failed for run=${runId}:`, e);
      }

      return result;
    },
  };
}

export async function processDetectionJob(
  job: DetectionJob,
  options: ProcessDetectionJobOptions = {},
): Promise<void> {
  const storage = getStorage();
  const bucket = options.tokenBucket ?? llmTokenBucket;

  // Step 1:queued → running
  await db.detectionRun.update({
    where: { id: job.runId },
    data: { status: "running", started_at: new Date(), stage: "extracting" },
  });

  try {
    // Step 2:读 file row 拿 storage_path
    const file = await db.uploadedFile.findUnique({ where: { id: job.fileId } });
    if (!file) throw new Error(`UploadedFile ${job.fileId} not found`);

    // Step 3:storage.read
    const buf = await storage.read(file.storage_path);

    // Step 4:parseDocument(P1)
    // P1 parseDocument 接受 filename(按扩展名分派),不是 mime type
    const parsed = await parseDocument(buf, file.filename);

    // Step 4b: 文本脱敏 (送 LLM 前 mask 手机号/邮箱/身份证/座机)
    // 防止用户文档中的客户/员工敏感信息被发送到外部 LLM 服务造成泄露。
    // extracted_text 字段也存脱敏后版本(DB 不留敏感数据,原文仅在 storage docx)。
    const sanitized = sanitizeText(parsed.text);
    if (totalRedacted(sanitized) > 0) {
      const c = sanitized.redactedCount;
      // eslint-disable-next-line no-console
      console.log(
        `[detectionWorker] text sanitized run=${job.runId}: phone=${c.phone} landline=${c.landline} idCard=${c.idCard} email=${c.email}`,
      );
    }
    parsed.text = sanitized.text;
    if (parsed.textWithImageMarkers) {
      parsed.textWithImageMarkers = sanitizeText(parsed.textWithImageMarkers).text;
    }

    // Step 5:LLM client + token bucket + trace 包装
    const baseLlm = await (options.llmFactory ?? createLLMFromActiveConfig)();
    const llm = bindLLMToRun(baseLlm, job.runId, bucket);

    // -----------------------------------------------------------------------
    // Step 5b: 判断 verification 模式 or baseline 模式
    //
    // verification 模式条件：prev_run_id 存在 且 force_full_review !== true
    // 如果 runVerificationPipeline 返回 mode="fallback"（S3/S4 降级），继续走 baseline
    // -----------------------------------------------------------------------
    const modeRow = await db.detectionRun.findUnique({
      where: { id: job.runId },
      select: { prev_run_id: true, force_full_review: true },
    });

    let isVerificationMode =
      !!(modeRow?.prev_run_id) && !modeRow?.force_full_review;

    // 🟡 #5: 提早查 prev.status, 避免 stage 跳变
    // 旧逻辑只看 prev_run_id 是否存在, 进 walkChain 后才发现 prev 没 completed 降级,
    // 此时 stage 已切到 d0_verification, fallback 后又切回 d0_holistic, 客户端 stage 显示会跳一下。
    // 现在提前在切换 stage 之前校验 prev.status === "completed" 且 user_id 一致, 不满足直接走 baseline。
    if (isVerificationMode && modeRow?.prev_run_id) {
      const prev = await db.detectionRun.findUnique({
        where: { id: modeRow.prev_run_id },
        select: { status: true, user_id: true },
      });
      if (prev?.status !== "completed" || prev.user_id !== job.userId) {
        isVerificationMode = false;
        // eslint-disable-next-line no-console
        console.log(
          `[detectionWorker] run=${job.runId} verification 提早降级: prev.status=${prev?.status ?? "null"}, user_match=${prev?.user_id === job.userId}, 走 baseline`,
        );
      }
    }

    if (isVerificationMode) {
      // ---- 验证模式分支 ----
      // stage → d0_verification
      await db.detectionRun.update({
        where: { id: job.runId },
        data: { stage: "d0_verification" },
      });

      const verResult = await runVerificationPipeline(job.runId, parsed.text, llm, job.userId);

      if (verResult.mode === "verification") {
        // 验证成功：写 verification_report + score + adoption_rate
        // detection_report 写 null（Q1: 选 A）
        // holistic_report 写 null（Q2）
        // 不调用 updateUserPatterns（Q2）
        // 不做 ProjectCase 归档（Q2 补充: 验证模式没有新需求 themes）
        // NOTE: 验证模式不产生新 detection_report，UI 需读 verification_report
        const tokenAgg = await db.lLMCallTrace.aggregate({
          where: { run_id: job.runId },
          _sum: { tokens_input: true, tokens_output: true },
        });

        // 修订链版本号（Q3: 正常递增）
        const prevVersionRow = await db.detectionRun.findUnique({
          where: { id: modeRow!.prev_run_id! },
          select: { version_number: true },
        });
        const versionNumber = prevVersionRow ? prevVersionRow.version_number + 1 : 2;

        // 计算 verification 模式的 severity 扁平列
        // baselineRun 的各 severity 计数已在 verificationPipeline 内读取并用于评分；
        // 这里需要从 prev run（即直接前序）补全，以便 GET /api/detect 列表轮询能正确展示。
        // verResult 本身不直接返回 baseline counts，需从 prev_run_id row 取。
        const prevRunForCounts = await db.detectionRun.findUnique({
          where: { id: modeRow!.prev_run_id! },
          select: { high_count: true, mid_count: true, low_count: true },
        });
        // verification report 里 resolved issues 各 severity 计数
        const vr = verResult.verificationReport;
        const resolvedHighV = vr.issues.filter(
          (i: { status: string; severity?: string }) => i.status === "resolved" && i.severity === "high",
        ).length;
        const resolvedMidV = vr.issues.filter(
          (i: { status: string; severity?: string }) => i.status === "resolved" && i.severity === "mid",
        ).length;
        const resolvedLowV = vr.issues.filter(
          (i: { status: string; severity?: string }) => i.status === "resolved" && i.severity === "low",
        ).length;
        const baseHigh = prevRunForCounts?.high_count ?? 0;
        const baseMid = prevRunForCounts?.mid_count ?? 0;
        const baseLow = prevRunForCounts?.low_count ?? 0;
        const remainingHigh = Math.max(0, baseHigh - resolvedHighV);
        const remainingMid = Math.max(0, baseMid - resolvedMidV);
        const remainingLow = Math.max(0, baseLow - resolvedLowV);
        const remainingCount = remainingHigh + remainingMid + remainingLow;

        await db.detectionRun.update({
          where: { id: job.runId },
          data: {
            status: "completed",
            stage: "completed",
            completed_at: new Date(),
            extracted_text: parsed.text,
            // detection_report 不写（验证模式不产生新 detection_report，UI 需读 verification_report）
            // holistic_report 不写（验证模式不产新综述，留 null）
            verification_report: verResult.verificationReport as unknown as object,
            score: verResult.scoreBreakdown.finalScore,
            grade: verResult.scoreBreakdown.grade,
            score_breakdown: verResult.scoreBreakdown.breakdown as unknown as object,
            prev_run_id: modeRow!.prev_run_id!,
            version_number: versionNumber,
            total_tokens_input: tokenAgg._sum.tokens_input ?? 0,
            total_tokens_output: tokenAgg._sum.tokens_output ?? 0,
            // 🟡 #1: 写 severity 扁平列，与 baseline 模式口径对齐，避免列表轮询显示 0/0/0
            total_issues: remainingCount,
            high_count: remainingHigh,
            mid_count: remainingMid,
            low_count: remainingLow,
            // Q5: adoption_rate = resolvedCount / pendingIssues.length（语义判断，比 hash diff 更准）
            ...(verResult.adoptionRate !== null
              ? { adoption_rate: verResult.adoptionRate }
              : {}),
          },
        });
        // 验证模式不调用 updateUserPatterns（Q2）
        // 验证模式不做 ProjectCase 归档（Q2 补充：只确认 v1 老问题，没有新需求 themes）
        return;
      }

      // mode === "fallback": S3/S4 降级，继续执行 baseline 模式
      // 🟡 #2: 调 notifyAdmin 留痕，运维不用盲查日志
      console.log(
        `[detectionWorker] run=${job.runId} verification fallback reason="${verResult.reason}", proceeding with baseline`,
      );
      await notifyAdmin(
        "warn",
        `run=${job.runId} verification fallback: ${verResult.reason}`,
        { runId: job.runId, userId: job.userId, reason: verResult.reason },
      );
    }

    // ---- Baseline 模式（原有逻辑，不动）----

    // stage → d0_holistic (D0 综述 LLM 慢调用,P50 ~30s)
    await db.detectionRun.update({
      where: { id: job.runId },
      data: { stage: "d0_holistic" },
    });

    // Step 6:跑检测 pipeline (D0 综述 + 多模态图)
    //
    // 关键决策: 如果当前 LLM 不支持 vision (supportsVision=false), 不传 images + textWithImageMarkers.
    // 因为 textWithImageMarkers 里有 `[图片N]` 占位 — 小模型看到占位会脑补图片内容产生幻觉 issue.
    // 不支持 vision 时只送 parsed.text (已剥掉占位), LLM 拿不到"这儿有图"的信号, 不会瞎评论图片.
    const visionEnabled = llm.supportsVision === true;
    const { report, holisticReport } = await runDetectionPipelineFull(
      parsed.text,
      llm,
      visionEnabled
        ? {
            images: parsed.images?.map((i) => ({ contentType: i.contentType, dataBase64: i.dataBase64 })),
            textWithImageMarkers: parsed.textWithImageMarkers,
          }
        : undefined,
    );

    // Step 7:聚合 token 用量(spec §4.2 LLMCallTrace 表)
    const tokenAgg = await db.lLMCallTrace.aggregate({
      where: { run_id: job.runId },
      _sum: { tokens_input: true, tokens_output: true },
    });

    // Step 8a:修订链路解析 — 单一真相源 prev_run_id。
    //   优先级:client 显式 prev_run_id (API 创建 run 时已写入) > 同 user + 同 filename 兜底。
    //   关键:链路解析 与 采纳率计算 完全解耦 — 即使采纳率算失败,prev_run_id /
    //        version_number 也照常落库,保证修订链不断。
    const currentRow = await db.detectionRun.findUnique({
      where: { id: job.runId },
      select: { prev_run_id: true },
    });
    let prevRun:
      | { id: string; detection_report: unknown; version_number: number }
      | null = null;

    if (currentRow?.prev_run_id) {
      // 显式 prev — 拉 detection_report (用于采纳率) + version_number (用于本 run 链增 1)
      const ep = await db.detectionRun.findUnique({
        where: { id: currentRow.prev_run_id },
        select: { id: true, detection_report: true, version_number: true },
      });
      if (ep) prevRun = ep;
    }
    if (!prevRun) {
      // fallback: 同 user + 同 filename 自动匹配 (兼容用户直接重传不点"提交新版本")
      prevRun = await findPrevCompletedRun(job.userId, file.filename, job.runId);
    }

    // 采纳率计算 (best-effort,失败不影响 prev_run_id / version_number 写入)
    let adoptionRate: number | null = null;
    if (prevRun?.detection_report) {
      try {
        const prevReport = prevRun.detection_report as unknown as DetectionReport;
        adoptionRate = computeAdoptionRate(prevReport, report);
      } catch (e) {
        console.warn(`[detectionWorker] adoption_rate compute failed for run=${job.runId}:`, e);
      }
    }

    // 修订链版本号:首版 1,后续 = prev.version_number + 1
    const versionNumber = prevRun ? prevRun.version_number + 1 : 1;

    // Step 8:running → completed,写扁平 meta 字段
    // D0 综述是唯一主舞台,用 D0 的 severity 统计作为有效计数
    const d0Items = holisticReport ? holisticReport.themes.flatMap((t) => t.items) : null;
    const effectiveCounts = d0Items
      ? {
          high: d0Items.filter((i) => i.severity === "high").length,
          mid: d0Items.filter((i) => i.severity === "mid").length,
          low: d0Items.filter((i) => (i.severity ?? "low") === "low").length,
          total: d0Items.length,
        }
      : {
          high: report.meta.severity_counts.high,
          mid: report.meta.severity_counts.mid,
          low: report.meta.severity_counts.low,
          total: report.meta.total_issues,
        };

    // 同步更新 detection_report 内嵌的 meta,保证 ReportView 读到的数据一致
    if (d0Items) {
      report.meta.severity_counts = { high: effectiveCounts.high, mid: effectiveCounts.mid, low: effectiveCounts.low };
      report.meta.total_issues = effectiveCounts.total;
    }

    // Step 8b: 评分（依赖 effectiveCounts + holisticReport）
    //
    // 输入字段:
    //   high/mid/low — 用 effectiveCounts (D0 优先,D0 失败时为空计数)
    //   N            — D0 themes 中 "需求 N: ..." 主题数
    //   missingFields— holisticReport.completeness_gaps 过滤 REQUIRED_FIELDS 后的计数
    //   llmAdjust    — holisticReport.adjustment ?? 0
    //
    // D0 失败 (holisticReport=null) 时仍要算分:
    //   - high/mid/low 用空计数 fallback
    //   - N=1 (退化为绝对扣分，等价 §4.4 "WDD = penalty")
    //   - missingFields=0, llmAdjust=0
    //   - grade 不写入 DB (设 null), 因为没 LLM 综述给等级
    //
    // 评分计算失败时 fail-safe: console.warn 后跳过, score/grade/score_breakdown 留 null
    let scoreResult: ScoreBreakdown | null = null;
    try {
      // N 检测多级 fallback (历史回归发现 7/12 case 单纯靠正则匹配失败 → N=0):
      //   1. 优先用 LLM 显式输出的 requirement_count (≥1)
      //   2. fallback 1: theme 标题正则匹配 "需求 N:" (老链路兼容, 偶尔命中)
      //   3. fallback 2: themes.length - 2 (假设其中 ~2 个是 "基础信息" + "全局风险" 元主题)
      //   4. 最后: 0 (走 scoring.ts 的 densityDisabled 逻辑, 即 N=1, 标 banner)
      const REQ_THEME_RE = /需求\s*(\d+)\s*[：:]\s*(.+)/;

      let N = 0;
      let nSource: "llm" | "regex" | "estimate" | "fallback" = "fallback";

      if (holisticReport) {
        const explicitCount = holisticReport.requirement_count;
        if (typeof explicitCount === "number" && Number.isFinite(explicitCount) && explicitCount >= 1) {
          N = Math.floor(explicitCount);
          nSource = "llm";
        } else {
          const regexCount = holisticReport.themes.filter((t) => REQ_THEME_RE.test(t.title)).length;
          if (regexCount >= 1) {
            N = regexCount;
            nSource = "regex";
          } else {
            const estimate = holisticReport.themes.length - 2;
            if (estimate >= 1) {
              N = estimate;
              nSource = "estimate";
            }
          }
        }
      }

      // eslint-disable-next-line no-console
      console.log(`[detectionWorker] run=${job.runId} N=${N} (source=${nSource}, themes=${holisticReport?.themes.length ?? 0}, requirement_count=${holisticReport?.requirement_count ?? "n/a"})`);

      const VALID_FIELDS = new Set(["项目背景", "干系人", "需求清单"]);
      const missingFields = holisticReport?.completeness_gaps
        ? holisticReport.completeness_gaps.filter((f) => VALID_FIELDS.has(f)).length
        : 0;

      const scoreInput: ScoreInput = {
        high: effectiveCounts.high,
        mid: effectiveCounts.mid,
        low: effectiveCounts.low,
        N,
        missingFields,
        llmAdjust: holisticReport?.adjustment ?? 0,
      };
      scoreResult = computeScore(scoreInput);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn(`[detectionWorker] computeScore failed for run=${job.runId}:`, e);
    }

    await db.detectionRun.update({
      where: { id: job.runId },
      data: {
        status: "completed",
        stage: "completed",
        completed_at: new Date(),
        // Prisma Json 列接受任意 serializable 对象
        detection_report: report as unknown as object,
        // R1: 独立列给列表查询用，避免列表拉整份 detection_report JSON
        project_name: typeof report.project_name === "string" ? report.project_name : null,
        total_issues: effectiveCounts.total,
        high_count: effectiveCounts.high,
        mid_count: effectiveCounts.mid,
        low_count: effectiveCounts.low,
        llm_calls: report.meta.llm_calls,
        total_tokens_input: tokenAgg._sum.tokens_input ?? 0,
        total_tokens_output: tokenAgg._sum.tokens_output ?? 0,
        // P5 Phase A: 持久化 docx 全文,给"Word 批注式"文档视角用
        extracted_text: parsed.text,
        // P5 Phase A: D0 综述报告 (Layer 2),失败/跳过时不写(列默认 NULL)
        ...(holisticReport
          ? { holistic_report: holisticReport as unknown as object }
          : {}),
        // 修订链路:prev_run_id + version_number 与采纳率解耦,即使采纳率算失败也写
        ...(prevRun ? { prev_run_id: prevRun.id } : {}),
        version_number: versionNumber,
        ...(adoptionRate !== null ? { adoption_rate: adoptionRate } : {}),
        // Step 8b: 评分结果写入三新列
        // D0 失败时不写 grade（没 LLM 综述，等级无意义），仅写 score + score_breakdown
        ...(scoreResult !== null
          ? {
              score: scoreResult.finalScore,
              ...(holisticReport ? { grade: scoreResult.grade } : {}),
              score_breakdown: scoreResult.breakdown as unknown as object,
            }
          : {}),
      },
    });

    // Step 8b:#A 个人化反馈 — 增量更新 UserPattern
    await updateUserPatterns(job.userId, holisticReport);

    // Step 9: ProjectCase 自动归档 — 暂停
    // ───────────────────────────────────────────────────────────────────
    // 历史背景:
    //   旧 D0 prompt 的 themes 标题是 "X、需求 N: <需求名>",每个需求一个 theme,
    //   归档逻辑用 regex 抽 seq + 名字,按需求维度逐条归档过关的需求到 ProjectCase。
    //
    // 新 D0 prompt (commit 81fa642 章节驱动 + 字段驱动) 的 themes 标题是固定 6 个值
    // ("一、基础信息" / "五、详细需求" 等),所有需求挤在一个 "五、详细需求" 的
    // items[] 数组里,不再每个需求一个 theme。原归档逻辑的 regex 完全不命中。
    //
    // TODO: 等案例库重设计 (docs/superpowers/specs/2026-05-06-case-library-redesign.md)
    //       拍板归档语义后再恢复。可能选项:
    //         A. 整文档级归档 (整份无 high → 归档一条)
    //         B. 让 D0 在 item 里加 requirement_index 字段 + 按 index 聚合
    //         C. 从 item.title regex 抽 "**需求 N**" 序号 (依赖格式稳定)
    //
    // 当前: 暂停自动归档。PM 仍可在 /admin/cases 手动新建 case。
    // ───────────────────────────────────────────────────────────────────
  } catch (err) {
    const msg = (err as Error)?.message ?? String(err);
    // 区分阶段便于运维排查 — parse 错误来自 docParser
    const stage =
      msg.startsWith("Empty buffer") || msg.startsWith("Unsupported format") || msg.includes("文件解析失败") || msg.includes(".doc 文件解析失败")
        ? "parse"
        : "pipeline";
    await db.detectionRun.update({
      where: { id: job.runId },
      data: {
        status: "failed",
        stage: "failed",
        completed_at: new Date(),
        error_message: `${stage}: ${msg}`,
      },
    });
    await notifyAdmin("error", `detection run ${job.runId} failed (${stage})`, {
      runId: job.runId,
      userId: job.userId,
      fileId: job.fileId,
      error: msg,
    });
    // 不 re-throw — queue 框架不需要再处理(handler 自己已写 DB.status=failed)
  }
}

/**
 * 查找同 user + 同 filename 的最近一次 completed run (排除当前 run)。
 * 用于:
 *   1. 采纳率计算 (detection_report)
 *   2. 修订链版本号递增 (version_number)
 */
async function findPrevCompletedRun(
  userId: string,
  filename: string,
  currentRunId: string,
): Promise<{ id: string; detection_report: unknown; version_number: number } | null> {
  const prev = await db.detectionRun.findFirst({
    where: {
      user_id: userId,
      status: "completed",
      id: { not: currentRunId },
      file: { filename },
    },
    orderBy: { completed_at: "desc" },
    select: { id: true, detection_report: true, version_number: true },
  });
  return prev ?? null;
}

/**
 * #A 增量更新 UserPattern。
 * 对 holisticReport.themes[].items[].title 所属 theme title 作为 category。
 * 懒更新滑动窗口：每次写入前检查 updated_at，若距今 ≥ 30 天则把
 * last_30d_count 滑入 prev_30d_count 并将 last_30d_count 重置为 1。
 */
export async function _updateUserPatternsForTest(
  userId: string,
  holisticReport: HolisticReviewReport | null,
): Promise<void> {
  return updateUserPatterns(userId, holisticReport);
}

async function updateUserPatterns(
  userId: string,
  holisticReport: HolisticReviewReport | null,
): Promise<void> {
  if (!holisticReport) return;

  // 以 theme title 作为 category (跨 detector 的维度标签)
  const categories = holisticReport.themes
    .filter((t) => t.items.length > 0)
    .map((t) => t.title);

  if (categories.length === 0) return;

  const now = new Date();

  await Promise.all(
    categories.map(async (category) => {
      try {
        // 查现有记录，判断是否需要滑动窗口
        const existing = await db.userPattern.findUnique({
          where: { user_id_category: { user_id: userId, category } },
          select: { last_30d_count: true, updated_at: true },
        });
        const daysSince = existing
          ? (Date.now() - existing.updated_at.getTime()) / 86_400_000
          : 999;
        const shouldRoll = existing && daysSince >= 30;

        await db.userPattern.upsert({
          where: { user_id_category: { user_id: userId, category } },
          create: {
            user_id: userId,
            category,
            hit_count: 1,
            last_30d_count: 1,
            prev_30d_count: 0,
            last_seen_at: now,
          },
          update: {
            hit_count: { increment: 1 },
            ...(shouldRoll
              ? {
                  prev_30d_count: existing!.last_30d_count,
                  last_30d_count: 1,
                }
              : { last_30d_count: { increment: 1 } }),
            last_seen_at: now,
          },
        });
      } catch (e) {
        // UserPattern 写入失败不阻断主流程
        console.warn(`[detectionWorker] UserPattern upsert failed for user=${userId} category=${category}:`, e);
      }
    }),
  );
}
