/**
 * lib/domain/__tests__/verificationWorker.test.ts
 *
 * 验证 pipeline worker 分支路径单元测试（T01, T06, T08, T09, T11, T13~T16）
 *
 * 测试对象:
 *   - runVerificationPipeline（lib/domain/verificationPipeline.ts）
 *   - runD0VerificationReview（lib/domain/detectors/d0_verificationReview.ts）
 *
 * 使用 vi.mock 隔离 DB 和 LLM 调用。
 *
 * 注意: 每个 it 里都用 mockFindUnique.mockReset() 重置队列，
 * 避免 vi.clearAllMocks() 不清空 mockResolvedValueOnce 队列的问题。
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import type { LLMClient, LLMCallOptions, LLMCallResult } from "@/lib/platform/llm";

// ---- Mock DB ----
vi.mock("@/lib/platform/db", () => ({
  db: {
    detectionRun: {
      findUnique: vi.fn(),
    },
  },
}));

import { db } from "@/lib/platform/db";
import { runVerificationPipeline } from "../verificationPipeline";
import { runD0VerificationReview } from "../detectors/d0_verificationReview";
import type { VerificationReport } from "../verificationTypes";

const mockFindUnique = db.detectionRun.findUnique as unknown as ReturnType<typeof vi.fn>;

// ---------------------------------------------------------------------------
// Global beforeEach: 每次测试前重置所有 mock（含 mockResolvedValueOnce 队列）
// vi.clearAllMocks() 只清 call 历史，vi.resetAllMocks() 才清 return value 队列
// ---------------------------------------------------------------------------

beforeEach(() => {
  vi.resetAllMocks();
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeV1HolisticReport(items: { title: string; severity: "high" | "mid" | "low" }[]) {
  return {
    themes: [
      {
        title: "一、基础信息缺失",
        items,
      },
    ],
    closing: "总评",
  };
}

function makeRunRow(overrides: Partial<{
  id: string;
  user_id: string;
  status: string;
  prev_run_id: string | null;
  holistic_report: unknown;
  verification_report: unknown;
  score_breakdown: unknown;
  high_count: number;
  mid_count: number;
  low_count: number;
}> = {}) {
  return {
    id: "run-v1",
    user_id: "test-user",
    status: "completed",
    prev_run_id: null,
    holistic_report: makeV1HolisticReport([
      { title: "**交付日期为空**", severity: "high" },
      { title: "**干系人未填**", severity: "mid" },
    ]),
    verification_report: null,
    score_breakdown: {
      finalScore: 50,
      grade: "D",
      breakdown: {
        WDD: 10,
        penalty: 50,
        N: 5,
        qualityRaw: 60,
        qualityFloor: 80,
        quality: 60,
        completenessPenalty: 0,
        adjust: 0,
        densityDisabled: false,
      },
    },
    high_count: 1,
    mid_count: 1,
    low_count: 0,
    ...overrides,
  };
}

function makeLLMWithVerificationResponse(
  verificationReport: VerificationReport,
): LLMClient {
  return {
    async call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>> {
      return {
        text: JSON.stringify(verificationReport),
        json: verificationReport as unknown as T,
        usage: { input: 100, output: 50 },
        elapsed_ms: 0,
        cached: false,
        trace: opts.traceContext,
      };
    },
  };
}

function makeLLMWithRawResponse(raw: unknown): LLMClient {
  return {
    async call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>> {
      return {
        text: JSON.stringify(raw),
        json: raw as unknown as T,
        usage: { input: 100, output: 50 },
        elapsed_ms: 0,
        cached: false,
        trace: opts.traceContext,
      };
    },
  };
}

/** 构造最小的 verification LLM 响应（无任何 issues，resolvedCount=0） */
function noopLLM() {
  return makeLLMWithVerificationResponse({
    issues: [],
    summary: "",
    resolvedCount: 0,
    remainingCount: 0,
  });
}

// ---------------------------------------------------------------------------
// T01: prev_run_id=null → walkChain 直接 fallback（baseline）
// ---------------------------------------------------------------------------

describe("T01: prev_run_id=null → baseline", () => {
  it("current run 无 prev_run_id → mode=fallback", async () => {
    mockFindUnique.mockResolvedValueOnce({
      prev_run_id: null,
    });

    const result = await runVerificationPipeline("run-v2", "文档全文", noopLLM(), "test-user");

    expect(result.mode).toBe("fallback");
  });
});

// ---------------------------------------------------------------------------
// T06: 多版 v1→v2→v3：v2 resolved 3 条，v3 基于剩余 pending 验证
// ---------------------------------------------------------------------------

describe("T06: 多版链（v1→v2→v3）", () => {
  it("v3 的 pendingIssues = v1 issues - v2 resolved", async () => {
    // v1 有 3 条 issues（0_0, 0_1, 0_2）
    const v1HolisticReport = {
      themes: [
        {
          title: "一、基础信息缺失",
          items: [
            { title: "issue-A", severity: "high" },
            { title: "issue-B", severity: "mid" },
            { title: "issue-C", severity: "low" },
          ],
        },
      ],
    };
    const v1 = makeRunRow({
      id: "run-v1",
      holistic_report: v1HolisticReport,
      high_count: 1,
      mid_count: 1,
      low_count: 1,
    });

    // v2：resolved 0_0（issue-A），verification_report 存在
    const v2VerificationReport: VerificationReport = {
      issues: [
        { issueRef: "0_0", issueTitle: "issue-A", status: "resolved", severity: "high" },
        { issueRef: "0_1", issueTitle: "issue-B", status: "persists", severity: "mid" },
        { issueRef: "0_2", issueTitle: "issue-C", status: "persists", severity: "low" },
      ],
      summary: "resolved 1/3",
      resolvedCount: 1,
      remainingCount: 2,
    };
    const v2 = makeRunRow({
      id: "run-v2",
      prev_run_id: "run-v1",
      holistic_report: null,
      verification_report: v2VerificationReport,
      score_breakdown: v1.score_breakdown,
    });

    // v3 的验证：只验证 0_1 和 0_2（0_0 已 resolved）
    const v3LLMResponse: VerificationReport = {
      issues: [
        { issueRef: "0_1", issueTitle: "issue-B", status: "resolved", severity: "mid" },
        { issueRef: "0_2", issueTitle: "issue-C", status: "persists", severity: "low" },
      ],
      summary: "resolved 1/2",
      resolvedCount: 1,
      remainingCount: 1,
    };

    // findUnique 调用顺序:
    //   1. 查 run-v3 的 prev_run_id → { prev_run_id: "run-v2" }
    //   2. walkChain: 查 run-v2 → v2
    //   3. walkChain: 查 run-v1 → v1（v1.prev_run_id=null，停止）
    mockFindUnique
      .mockResolvedValueOnce({ prev_run_id: "run-v2" }) // v3 的 modeRow
      .mockResolvedValueOnce(v2)  // walkChain: run-v2
      .mockResolvedValueOnce(v1); // walkChain: run-v1

    const llm = makeLLMWithVerificationResponse(v3LLMResponse);
    const callSpy = vi.spyOn(llm, "call");

    const result = await runVerificationPipeline("run-v3", "当前文档全文", llm, "test-user");

    expect(result.mode).toBe("verification");
    if (result.mode !== "verification") return;

    // LLM 只应收到 2 条 pending（0_0 已被 v2 resolved）
    const userPrompt = callSpy.mock.calls[0][0].user;
    expect(userPrompt).toContain("0_1");
    expect(userPrompt).toContain("0_2");
    expect(userPrompt).not.toContain("0_0"); // 已 resolved，不传给 LLM

    expect(result.verificationReport.resolvedCount).toBe(1);
    expect(result.verificationReport.remainingCount).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// T09: prevRun 失效 → fallback（S3）
// ---------------------------------------------------------------------------

describe("T09: S3 降级条件", () => {
  it("prevRun.status=failed → mode=fallback", async () => {
    const v1 = makeRunRow({ id: "run-v1", status: "failed" });

    mockFindUnique
      .mockResolvedValueOnce({ prev_run_id: "run-v1" })
      .mockResolvedValueOnce(v1);

    const result = await runVerificationPipeline("run-v2", "文档全文", noopLLM(), "test-user");
    expect(result.mode).toBe("fallback");
    if (result.mode !== "fallback") return;
    expect(result.reason).toContain("failed");
  });

  it("v1 holistic_report=null → mode=fallback", async () => {
    const v1 = makeRunRow({ id: "run-v1", holistic_report: null });

    mockFindUnique
      .mockResolvedValueOnce({ prev_run_id: "run-v1" })
      .mockResolvedValueOnce(v1);

    const result = await runVerificationPipeline("run-v2", "文档全文", noopLLM(), "test-user");
    expect(result.mode).toBe("fallback");
    if (result.mode !== "fallback") return;
    expect(result.reason).toContain("holistic_report");
  });

  it("pendingIssues 为空（v1 全 0 issues）→ mode=fallback", async () => {
    const v1 = makeRunRow({
      id: "run-v1",
      holistic_report: { themes: [], closing: "空文档" }, // 无任何 items
    });

    mockFindUnique
      .mockResolvedValueOnce({ prev_run_id: "run-v1" })
      .mockResolvedValueOnce(v1);

    const result = await runVerificationPipeline("run-v2", "文档全文", noopLLM(), "test-user");
    expect(result.mode).toBe("fallback");
    if (result.mode !== "fallback") return;
    expect(result.reason).toContain("0 issues");
  });
});

// ---------------------------------------------------------------------------
// T11: chain 追溯跨 3 版（v3 prev=v2 prev=v1）→ walkChain 正确找到 v1 baseline
// ---------------------------------------------------------------------------

describe("T11: chain 追溯跨 3 版", () => {
  it("walkChain 从 v2 追溯，正确找到 v1 作为 baseline", async () => {
    const v1 = makeRunRow({ id: "run-v1", prev_run_id: null });
    const v2 = makeRunRow({ id: "run-v2", prev_run_id: "run-v1", holistic_report: null });

    // v3 的 prev_run_id = "run-v2"
    // walkChain("run-v2") → [v2, v1]
    // v1Run = v1（末端），v1.holistic_report 有效 → 进入 LLM 调用
    mockFindUnique
      .mockResolvedValueOnce({ prev_run_id: "run-v2" }) // v3 的 modeRow
      .mockResolvedValueOnce(v2)   // walkChain: run-v2
      .mockResolvedValueOnce(v1);  // walkChain: run-v1

    const result = await runVerificationPipeline(
      "run-v3",
      "文档全文",
      makeLLMWithVerificationResponse({
        issues: [
          { issueRef: "0_0", issueTitle: "交付日期为空", status: "resolved", severity: "high" },
          { issueRef: "0_1", issueTitle: "干系人未填", status: "persists", severity: "mid" },
        ],
        summary: "进度",
        resolvedCount: 1,
        remainingCount: 1,
      }),
      "test-user",
    );

    expect(result.mode).toBe("verification");
    if (result.mode !== "verification") return;
    expect(result.verificationReport.resolvedCount).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// T13: walkChain 环检测 — prev_run_id 形成环 → 不死循环，降级 fallback
// ---------------------------------------------------------------------------

describe("T13: walkChain 环检测", () => {
  it("run-A → run-B → run-A 形成环 → 不死循环，降级 fallback", async () => {
    // 构造环：run-A.prev_run_id = "run-B"，run-B.prev_run_id = "run-A"
    // walkChain("run-A") → run-A（加入 visited）→ run-B（加入 visited）→ run-A（已在 visited，break）
    // chain = [run-A, run-B]，均 holistic_report=null → v1Run=run-B → fallback
    const runA = makeRunRow({
      id: "run-A",
      prev_run_id: "run-B",
      holistic_report: null,
      status: "completed",
    });
    const runB = makeRunRow({
      id: "run-B",
      prev_run_id: "run-A",
      holistic_report: null,
      status: "completed",
    });

    mockFindUnique
      .mockResolvedValueOnce({ prev_run_id: "run-A" }) // current run modeRow
      .mockResolvedValueOnce(runA)   // walkChain: run-A
      .mockResolvedValueOnce(runB);  // walkChain: run-B（run-A 是环，break 后不再查）

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const result = await runVerificationPipeline(
        "run-v2",
        "文档全文",
        noopLLM(),
        "test-user",
      );
      // 因为 run-B（末端）holistic_report=null → fallback
      expect(result.mode).toBe("fallback");
      // 环检测 warn 应被触发
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("walkChain 检测到环"),
      );
    } finally {
      warnSpy.mockRestore();
    }
  });
});

// ---------------------------------------------------------------------------
// T14: prevRun.status="failed" → 降级（已在 T09 覆盖）
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// T15: LLM 幻觉 issueRef → 被丢弃 + warn
// ---------------------------------------------------------------------------

describe("T15: LLM hallucinated issueRef", () => {
  it("LLM 输出了不在 pendingIssues 里的 issueRef → 被丢弃，缺的补 cant_tell", async () => {
    const pendingIssues = [
      { issueRef: "0_0", issueTitle: "交付日期为空", severity: "high" as const },
    ];

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      // LLM 输出了幻觉 issueRef "99_99"，且漏报了正确的 "0_0"
      const rawResponse = {
        issues: [
          { issueRef: "99_99", issueTitle: "幻觉问题", status: "resolved", severity: "high" },
          // "0_0" 漏报 → 补 cant_tell
        ],
        summary: "x",
        resolvedCount: 1,
        remainingCount: 0,
      };

      const llm = makeLLMWithRawResponse(rawResponse);
      const result = await runD0VerificationReview("文档全文", pendingIssues, llm);

      // 幻觉 issueRef 被丢弃
      const refs = result.issues.map((i) => i.issueRef);
      expect(refs).not.toContain("99_99");

      // "0_0" 漏报 → 补 cant_tell
      const issue0 = result.issues.find((i) => i.issueRef === "0_0");
      expect(issue0?.status).toBe("cant_tell");

      // resolvedCount/remainingCount 自动重算
      expect(result.resolvedCount).toBe(0);
      expect(result.remainingCount).toBe(1);

      // warn 被调用（幻觉丢弃 + 漏报补 cant_tell）
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('幻觉 issueRef="99_99"'),
      );
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('漏报 issueRef="0_0"'),
      );
    } finally {
      warnSpy.mockRestore();
    }
  });
});

// ---------------------------------------------------------------------------
// T16: LLM 漏报 → 缺的默认 cant_tell
// ---------------------------------------------------------------------------

describe("T16: LLM 漏报", () => {
  it("LLM 只回了 1 条，pendingIssues 有 3 条 → 缺的 2 条补 cant_tell", async () => {
    const pendingIssues = [
      { issueRef: "0_0", issueTitle: "issue-A", severity: "high" as const },
      { issueRef: "0_1", issueTitle: "issue-B", severity: "mid" as const },
      { issueRef: "0_2", issueTitle: "issue-C", severity: "low" as const },
    ];

    const rawResponse = {
      issues: [
        { issueRef: "0_0", issueTitle: "issue-A", status: "resolved", severity: "high" },
        // 0_1 和 0_2 漏报
      ],
      summary: "仅回了 1 条",
      resolvedCount: 1,
      remainingCount: 0,
    };

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const llm = makeLLMWithRawResponse(rawResponse);
      const result = await runD0VerificationReview("文档全文", pendingIssues, llm);

      expect(result.issues).toHaveLength(3);
      const i1 = result.issues.find((i) => i.issueRef === "0_1");
      const i2 = result.issues.find((i) => i.issueRef === "0_2");
      expect(i1?.status).toBe("cant_tell");
      expect(i2?.status).toBe("cant_tell");

      // resolvedCount 重算
      expect(result.resolvedCount).toBe(1);
      expect(result.remainingCount).toBe(2);

      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('漏报 issueRef="0_1"'));
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('漏报 issueRef="0_2"'));
    } finally {
      warnSpy.mockRestore();
    }
  });
});

// ---------------------------------------------------------------------------
// T17: 单链 v1(baseline) → v2(verification)
//   向后兼容: baselineIdx 等于 chain 末端，新逻辑等价于旧逻辑
// ---------------------------------------------------------------------------

describe("T17: 单链 v1→v2，baselineIdx 等于末端（兼容旧逻辑）", () => {
  it("prevChain=[v1]，baselineIdx=0，正确用 v1 作 baseline", async () => {
    const v1 = makeRunRow({
      id: "run-v1",
      prev_run_id: null,
      holistic_report: makeV1HolisticReport([
        { title: "交付日期为空", severity: "high" },
      ]),
      high_count: 1,
      mid_count: 0,
      low_count: 0,
    });

    // findUnique 顺序:
    //   1. 查 run-v2 的 prev_run_id → { prev_run_id: "run-v1" }
    //   2. walkChain("run-v1") → v1（v1.prev_run_id=null，停止）
    mockFindUnique
      .mockResolvedValueOnce({ prev_run_id: "run-v1" })
      .mockResolvedValueOnce(v1);

    const llm = makeLLMWithVerificationResponse({
      issues: [
        { issueRef: "0_0", issueTitle: "交付日期为空", status: "resolved", severity: "high" },
      ],
      summary: "1/1 已解决",
      resolvedCount: 1,
      remainingCount: 0,
    });

    const result = await runVerificationPipeline("run-v2", "文档全文", llm, "test-user");

    // 应进入 verification 模式，并正确用 v1 作 baseline
    expect(result.mode).toBe("verification");
    if (result.mode !== "verification") return;
    expect(result.verificationReport.resolvedCount).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// T18: re-baseline 链 v1→v2→v3(force_full,有 holistic)→v4(verification)
//   walkChain 找到 v3 作 baseline，不是 v1
// ---------------------------------------------------------------------------

describe("T18: re-baseline 链，walkChain 找到最近的 baseline（v3），不是 v1", () => {
  it("prevChain=[v3,v2,v1]，v3 有 holistic_report → baselineIdx=0，用 v3 作 baseline", async () => {
    // v1: 原始 baseline，有 holistic_report（3 条 issues）
    const v1 = makeRunRow({
      id: "run-v1",
      prev_run_id: null,
      holistic_report: makeV1HolisticReport([
        { title: "issue-A", severity: "high" },
        { title: "issue-B", severity: "mid" },
        { title: "issue-C", severity: "low" },
      ]),
      high_count: 1,
      mid_count: 1,
      low_count: 1,
    });

    // v2: verification of v1，resolved issue-A
    const v2 = makeRunRow({
      id: "run-v2",
      prev_run_id: "run-v1",
      holistic_report: null,
      verification_report: {
        issues: [
          { issueRef: "0_0", issueTitle: "issue-A", status: "resolved", severity: "high" },
          { issueRef: "0_1", issueTitle: "issue-B", status: "persists", severity: "mid" },
          { issueRef: "0_2", issueTitle: "issue-C", status: "persists", severity: "low" },
        ],
        summary: "1/3",
        resolvedCount: 1,
        remainingCount: 2,
      } satisfies VerificationReport,
      score_breakdown: v1.score_breakdown,
    });

    // v3: force_full_review=true，有 holistic_report（2 条 issues，全新起点）
    const v3HolisticReport = makeV1HolisticReport([
      { title: "new-issue-X", severity: "high" },
      { title: "new-issue-Y", severity: "mid" },
    ]);
    const v3 = makeRunRow({
      id: "run-v3",
      prev_run_id: "run-v2",
      holistic_report: v3HolisticReport,
      verification_report: null,
      high_count: 1,
      mid_count: 1,
      low_count: 0,
      score_breakdown: {
        finalScore: 60,
        grade: "C",
        breakdown: {
          WDD: 12,
          penalty: 40,
          N: 5,
          qualityRaw: 65,
          qualityFloor: 80,
          quality: 65,
          completenessPenalty: 0,
          adjust: 0,
          densityDisabled: false,
        },
      },
    });

    // v4: verification of v3
    // findUnique 顺序:
    //   1. 查 run-v4 的 prev_run_id → { prev_run_id: "run-v3" }
    //   2. walkChain: run-v3 → v3
    //   3. walkChain: run-v2 → v2
    //   4. walkChain: run-v1 → v1（停止）
    mockFindUnique
      .mockResolvedValueOnce({ prev_run_id: "run-v3" })
      .mockResolvedValueOnce(v3)
      .mockResolvedValueOnce(v2)
      .mockResolvedValueOnce(v1);

    const llm = makeLLMWithVerificationResponse({
      issues: [
        { issueRef: "0_0", issueTitle: "new-issue-X", status: "resolved", severity: "high" },
        { issueRef: "0_1", issueTitle: "new-issue-Y", status: "persists", severity: "mid" },
      ],
      summary: "1/2",
      resolvedCount: 1,
      remainingCount: 1,
    });
    const callSpy = vi.spyOn(llm, "call");

    const result = await runVerificationPipeline("run-v4", "当前文档全文", llm, "test-user");

    expect(result.mode).toBe("verification");
    if (result.mode !== "verification") return;

    // LLM 应收到 v3 的 2 条 pending（0_0, 0_1），而不是 v1 的 3 条
    const userPrompt = callSpy.mock.calls[0][0].user;
    expect(userPrompt).toContain("new-issue-X");
    expect(userPrompt).toContain("new-issue-Y");
    // v1 的 issues 不应出现
    expect(userPrompt).not.toContain("issue-A");
    expect(userPrompt).not.toContain("issue-B");

    expect(result.verificationReport.resolvedCount).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// T19: cumulativeResolved 不跨越 re-baseline
//   v3 之后的 verifications 不会去合并 v2 针对 v1 的 resolved 集合
// ---------------------------------------------------------------------------

describe("T19: cumulativeResolved 范围不跨越 re-baseline", () => {
  it("v4 验证 v3 时，v2 针对 v1 的 resolved 不会混入 cumulativeResolved", async () => {
    // v1: baseline，有 issue-A(0_0)、issue-B(0_1)
    const v1 = makeRunRow({
      id: "run-v1",
      prev_run_id: null,
      holistic_report: makeV1HolisticReport([
        { title: "issue-A", severity: "high" },
        { title: "issue-B", severity: "mid" },
      ]),
      high_count: 1,
      mid_count: 1,
      low_count: 0,
    });

    // v2: resolved issue-A (0_0) 针对 v1
    const v2 = makeRunRow({
      id: "run-v2",
      prev_run_id: "run-v1",
      holistic_report: null,
      verification_report: {
        issues: [
          { issueRef: "0_0", issueTitle: "issue-A", status: "resolved", severity: "high" },
          { issueRef: "0_1", issueTitle: "issue-B", status: "persists", severity: "mid" },
        ],
        summary: "1/2",
        resolvedCount: 1,
        remainingCount: 1,
      } satisfies VerificationReport,
      score_breakdown: v1.score_breakdown,
    });

    // v3: force_full_review → 新 baseline，只有 new-issue-X(0_0)、new-issue-Y(0_1)
    // 注意：v3 的 issueRef 命名也是 "0_0"/"0_1"，但属于 v3 baseline，与 v1 的 "0_0" 是不同语义
    const v3HolisticReport = makeV1HolisticReport([
      { title: "new-issue-X", severity: "high" },
      { title: "new-issue-Y", severity: "mid" },
    ]);
    const v3 = makeRunRow({
      id: "run-v3",
      prev_run_id: "run-v2",
      holistic_report: v3HolisticReport,
      verification_report: null,
      high_count: 1,
      mid_count: 1,
      low_count: 0,
      score_breakdown: {
        finalScore: 55,
        grade: "D",
        breakdown: {
          WDD: 10,
          penalty: 45,
          N: 4,
          qualityRaw: 60,
          qualityFloor: 80,
          quality: 60,
          completenessPenalty: 0,
          adjust: 0,
          densityDisabled: false,
        },
      },
    });

    // v4 验证 v3: prevChain = [v3, v2, v1]，baselineIdx = 0（v3 有 holistic_report）
    // cumulativeResolved 范围 = prevChain[0..baselineIdx-1] = 空集
    // 因此 v4 看到的 pending = v3 的全部 2 条（不受 v2 resolved 0_0 影响）
    mockFindUnique
      .mockResolvedValueOnce({ prev_run_id: "run-v3" })
      .mockResolvedValueOnce(v3)
      .mockResolvedValueOnce(v2)
      .mockResolvedValueOnce(v1);

    const llm = makeLLMWithVerificationResponse({
      issues: [
        { issueRef: "0_0", issueTitle: "new-issue-X", status: "persists", severity: "high" },
        { issueRef: "0_1", issueTitle: "new-issue-Y", status: "persists", severity: "mid" },
      ],
      summary: "0/2 未解决",
      resolvedCount: 0,
      remainingCount: 2,
    });
    const callSpy = vi.spyOn(llm, "call");

    const result = await runVerificationPipeline("run-v4", "当前文档全文", llm, "test-user");

    expect(result.mode).toBe("verification");
    if (result.mode !== "verification") return;

    // LLM 应收到 v3 的全部 2 条 pending（v2 针对 v1 的 resolved 不应影响这里）
    const userPrompt = callSpy.mock.calls[0][0].user;
    expect(userPrompt).toContain("new-issue-X");
    expect(userPrompt).toContain("new-issue-Y");

    // resolvedCount=0（v3 的两条都未解决）
    expect(result.verificationReport.resolvedCount).toBe(0);
    expect(result.verificationReport.remainingCount).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// T-FB-1: runD0VerificationReview throw → mode=fallback, reason 含 "LLM format error"
// ---------------------------------------------------------------------------

describe("T-FB-1: runD0VerificationReview throw → mode=fallback", () => {
  it("S4: LLM 返回无效格式 → mode=fallback, reason 含 'LLM format error'", async () => {
    const v1 = makeRunRow({
      id: "run-v1",
      prev_run_id: null,
      holistic_report: makeV1HolisticReport([
        { title: "交付日期为空", severity: "high" },
      ]),
      high_count: 1,
      mid_count: 0,
      low_count: 0,
    });

    mockFindUnique
      .mockResolvedValueOnce({ prev_run_id: "run-v1" }) // v2 的 modeRow
      .mockResolvedValueOnce(v1); // walkChain: run-v1

    // LLM 返回没有 issues 数组的对象 → parseAndValidateVerificationResponse 抛错
    const badLLM: LLMClient = {
      async call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>> {
        return {
          text: '{"no_issues_field": true}',
          json: { no_issues_field: true } as unknown as T,
          usage: { input: 100, output: 50 },
          elapsed_ms: 0,
          cached: false,
          trace: opts.traceContext,
        };
      },
    };

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const result = await runVerificationPipeline("run-v2", "文档全文", badLLM, "test-user");

      expect(result.mode).toBe("fallback");
      if (result.mode !== "fallback") return;
      expect(result.reason).toContain("LLM format error");
    } finally {
      warnSpy.mockRestore();
    }
  });
});

// ---------------------------------------------------------------------------
// T-FB-2: pendingIssues 全被 cumulativeResolved 过滤后为空 → mode=fallback
// ---------------------------------------------------------------------------

describe("T-FB-2: 所有 v1 issues 已在中间版本 resolved → mode=fallback", () => {
  it("pendingIssues 经 cumulativeResolved 全部过滤后为空 → mode=fallback, reason 含 'all v1 issues already resolved'", async () => {
    // v1: baseline，有 3 条 issues
    const v1 = makeRunRow({
      id: "run-v1",
      prev_run_id: null,
      holistic_report: makeV1HolisticReport([
        { title: "issue-A", severity: "high" },
        { title: "issue-B", severity: "mid" },
        { title: "issue-C", severity: "low" },
      ]),
      high_count: 1,
      mid_count: 1,
      low_count: 1,
    });

    // v2: verification，把 v1 的 3 条全部标为 resolved
    const v2 = makeRunRow({
      id: "run-v2",
      prev_run_id: "run-v1",
      holistic_report: null,
      verification_report: {
        issues: [
          { issueRef: "0_0", issueTitle: "issue-A", status: "resolved", severity: "high" },
          { issueRef: "0_1", issueTitle: "issue-B", status: "resolved", severity: "mid" },
          { issueRef: "0_2", issueTitle: "issue-C", status: "resolved", severity: "low" },
        ],
        summary: "3/3 全部解决",
        resolvedCount: 3,
        remainingCount: 0,
      },
      score_breakdown: v1.score_breakdown,
    });

    // v3 验证 v2 → prevChain = [v2, v1]，baselineIdx = 1 (v1 有 holistic_report)
    // cumulativeResolved 范围 = prevChain[0..0] = [v2] → 3 条全部 resolved
    // pendingIssues = v1 issues - resolved = 0 条 → mode=fallback
    mockFindUnique
      .mockResolvedValueOnce({ prev_run_id: "run-v2" }) // v3 的 modeRow
      .mockResolvedValueOnce(v2)  // walkChain: run-v2
      .mockResolvedValueOnce(v1); // walkChain: run-v1

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const result = await runVerificationPipeline("run-v3", "文档全文", noopLLM(), "test-user");

      expect(result.mode).toBe("fallback");
      if (result.mode !== "fallback") return;
      expect(result.reason).toContain("all v1 issues already resolved");
    } finally {
      warnSpy.mockRestore();
    }
  });
});

// ---------------------------------------------------------------------------
// T-FB-3: baselineRun.score_breakdown=null → mode=fallback
// ---------------------------------------------------------------------------

describe("T-FB-3: baselineRun.score_breakdown=null → mode=fallback", () => {
  it("baseline run score_breakdown 为 null（旧数据场景）→ mode=fallback, reason 含 'no score_breakdown'", async () => {
    // v1: baseline，但 score_breakdown=null（旧数据场景，评分未落库）
    const v1 = makeRunRow({
      id: "run-v1",
      prev_run_id: null,
      holistic_report: makeV1HolisticReport([
        { title: "交付日期为空", severity: "high" },
      ]),
      score_breakdown: null, // 旧数据：无评分
      high_count: 1,
      mid_count: 0,
      low_count: 0,
    });

    mockFindUnique
      .mockResolvedValueOnce({ prev_run_id: "run-v1" }) // v2 的 modeRow
      .mockResolvedValueOnce(v1); // walkChain: run-v1

    // LLM 正常返回有效响应（到达评分计算时才会触发降级）
    const llm = makeLLMWithVerificationResponse({
      issues: [
        { issueRef: "0_0", issueTitle: "交付日期为空", status: "resolved", severity: "high" },
      ],
      summary: "1/1 已解决",
      resolvedCount: 1,
      remainingCount: 0,
    });

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const result = await runVerificationPipeline("run-v2", "文档全文", llm, "test-user");

      expect(result.mode).toBe("fallback");
      if (result.mode !== "fallback") return;
      expect(result.reason).toContain("no score_breakdown");
    } finally {
      warnSpy.mockRestore();
    }
  });
});
