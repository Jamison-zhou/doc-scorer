/**
 * lib/domain/detectors/d0_verificationReview.ts
 *
 * D0 验证模式 LLM 调用函数。
 *
 * 职责：
 *   - 接收当前版本全文 + v1 pending issues 列表
 *   - 单次 LLM 调用，判断每条 pending issue 是否已被修复
 *   - 返回 VerificationReport（含 LLM 健壮性处理）
 *
 * 健壮性处理（S4）：
 *   - issueRef hallucination：LLM 输出的 issueRef 不在 pendingIssues 里 → 丢弃 + warn
 *   - 缺漏：LLM 只回了 M 条，pendingIssues 有 N 条 (M<N) → 缺的默认 cant_tell（保守）
 *   - 格式异常：JSON 解析失败 / status 不在 enum 里 → throw，让 verificationPipeline 降级
 *
 * 设计文档: .review-log/20260506_verification_mode_design.md §5
 */

import type { LLMClient } from "@/lib/platform/llm";
import type {
  VerificationReport,
  VerificationIssueResult,
  PendingIssue,
} from "../verificationTypes";

// ---------------------------------------------------------------------------
// Prompt
// ---------------------------------------------------------------------------

const D0_VERIFICATION_SYSTEM_PROMPT = `你是一名挑剔的产品经理，你的任务不是重新审查文档，而是**核实修改情况**。
你手上有一份上版需求文档中已识别的问题清单（v1 pending issues）。
阅读本版文档全文，逐条判断每个问题是否已被修复。

# 输出格式

输出严格 JSON，顶层 schema:
{
  "issues": [
    {
      "issueRef": "1_0",
      "issueTitle": "**交付日期为空**: 「要求交付日期」一栏没填",
      "status": "resolved",
      "evidence": "本版第2页「要求交付日期: 2026-08-01」已明确填写",
      "severity": "high"
    }
  ],
  "summary": "解决了 5/8 条问题，3 条 high 级仍未修复",
  "resolvedCount": 5,
  "remainingCount": 3,
  "progressAdjust": 0,
  "progressAdjustReason": ""
}

# 判断规则

- **resolved**: 问题描述的情况已在本版文档中消除，有原文证据
- **persists**: 本版文档仍然存在相同问题，或改动与要求无关
- **cant_tell**: 无法判断（文档截断/指代不清），等同于 persists 参与评分（保守处理）

# 注意

- 只判断给定问题，不发现新问题（即使文档有其他漏洞，不输出）
- evidence 引用本版文档原文（≤120字），若为"resolved"必须给证据
- progressAdjust: 整数 -5 到 +5，0 表示进度正常；当修改方向正确但不够彻底时可给正值
- **绝对不要**在 issues 里新增不在输入清单中的问题条目

# 输入会包括

1. 本版文档全文
2. v1 pending issues 清单（每条含 issueRef / issueTitle / severity）`;

function buildVerificationUserPrompt(
  fullText: string,
  pendingIssues: PendingIssue[],
): string {
  const issueList = pendingIssues
    .map(
      (i, idx) =>
        `${idx + 1}. [issueRef=${i.issueRef}] [${i.severity.toUpperCase()}] ${i.issueTitle}`,
    )
    .join("\n");

  return `# v1 Pending Issues 清单（${pendingIssues.length} 条，需逐条验证）:

${issueList}

# 本版文档全文:

${fullText}

---

请按 system prompt 的 schema 输出 JSON 报告。`;
}

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

const VALID_STATUSES = new Set<string>(["resolved", "persists", "cant_tell"]);

/**
 * 解析并校验 LLM 输出的原始 JSON，返回 VerificationReport。
 *
 * 健壮性规则：
 *   - issueRef 不在 pendingSet 里 → 丢弃 + warn
 *   - status 不在枚举里 → 视作 cant_tell + warn（单条降级而不是整体抛出）
 *   - LLM 漏报的 issue → 补 cant_tell
 *   - JSON 结构异常（缺 issues 数组）→ throw（让上层降级到 baseline）
 */
function parseAndValidateVerificationResponse(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rawJson: any,
  pendingIssues: PendingIssue[],
): VerificationReport {
  // 结构异常检测
  if (!rawJson || typeof rawJson !== "object" || !Array.isArray(rawJson.issues)) {
    throw new Error(
      "[d0_verification] LLM 输出格式异常: 缺少 issues 数组",
    );
  }

  const pendingMap = new Map<string, PendingIssue>(
    pendingIssues.map((p) => [p.issueRef, p]),
  );
  const pendingRefs = new Set<string>(pendingIssues.map((p) => p.issueRef));
  const seenRefs = new Set<string>();
  const validatedIssues: VerificationIssueResult[] = [];

  for (const rawItem of rawJson.issues as unknown[]) {
    if (!rawItem || typeof rawItem !== "object") continue;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const item = rawItem as any;

    const issueRef: string = String(item.issueRef ?? "");

    // S4: issueRef hallucination — 不在 pendingIssues 里 → 丢弃 + warn
    if (!pendingRefs.has(issueRef)) {
      console.warn(
        `[d0_verification] LLM 输出了幻觉 issueRef="${issueRef}"，已丢弃`,
      );
      continue;
    }

    seenRefs.add(issueRef);
    const pending = pendingMap.get(issueRef)!;

    // S4: status 不在枚举里 → 单条降级为 cant_tell
    let status = String(item.status ?? "");
    if (!VALID_STATUSES.has(status)) {
      console.warn(
        `[d0_verification] issueRef="${issueRef}" status="${status}" 不合法，降级为 cant_tell`,
      );
      status = "cant_tell";
    }

    validatedIssues.push({
      issueRef,
      issueTitle: typeof item.issueTitle === "string" ? item.issueTitle : pending.issueTitle,
      status: status as VerificationIssueResult["status"],
      evidence: typeof item.evidence === "string" ? item.evidence : undefined,
      severity: pending.severity, // 始终用 v1 的 severity，不信任 LLM
    });
  }

  // S4: 缺漏 — LLM 没回的 issue → 默认 cant_tell（保守计入 persists）
  for (const p of pendingIssues) {
    if (!seenRefs.has(p.issueRef)) {
      console.warn(
        `[d0_verification] LLM 漏报 issueRef="${p.issueRef}"，补 cant_tell`,
      );
      validatedIssues.push({
        issueRef: p.issueRef,
        issueTitle: p.issueTitle,
        status: "cant_tell",
        severity: p.severity,
      });
    }
  }

  const resolvedCount = validatedIssues.filter((i) => i.status === "resolved").length;
  const remainingCount = validatedIssues.length - resolvedCount;

  // progressAdjust clamp ±5
  let progressAdjust: number | undefined;
  if (typeof rawJson.progressAdjust === "number" && !isNaN(rawJson.progressAdjust)) {
    progressAdjust = Math.min(5, Math.max(-5, Math.round(rawJson.progressAdjust)));
  }

  return {
    issues: validatedIssues,
    summary: typeof rawJson.summary === "string" ? rawJson.summary : `已验证 ${pendingIssues.length} 条问题`,
    resolvedCount,
    remainingCount,
    progressAdjust,
    progressAdjustReason:
      typeof rawJson.progressAdjustReason === "string"
        ? rawJson.progressAdjustReason
        : undefined,
  };
}

// ---------------------------------------------------------------------------
// Main exported function
// ---------------------------------------------------------------------------

/**
 * 运行 D0 验证模式 LLM 调用。
 *
 * @param fullText    当前版本文档全文
 * @param pendingIssues  v1 中尚未 resolved 的 issue 列表
 * @param llm         LLM client（已 bindLLMToRun 包装）
 * @returns VerificationReport
 * @throws  JSON 解析失败 / 格式异常时抛出（调用方负责降级到 baseline 模式）
 */
export async function runD0VerificationReview(
  fullText: string,
  pendingIssues: PendingIssue[],
  llm: LLMClient,
): Promise<VerificationReport> {
  const userPrompt = buildVerificationUserPrompt(fullText, pendingIssues);

  const result = await llm.call<unknown>({
    system: D0_VERIFICATION_SYSTEM_PROMPT,
    user: userPrompt,
    jsonSchema: { type: "object" },
    temperature: 0,
    maxTokens: 4000,
    // timeout 不再硬编码 — 由 LLMConfig.timeout_ms 决定 (admin/llm 后台可调)。
    retries: 1,
    traceContext: { stage: "d0_verification" },
  });

  if (!result.json) {
    throw new Error("[d0_verification] LLM 返回空 JSON");
  }

  return parseAndValidateVerificationResponse(result.json, pendingIssues);
}
