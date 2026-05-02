import { describe, it, expect } from "vitest";
import { applyRewrites, REWRITER_SYSTEM_PROMPT, BATCH_SIZE } from "./rewriter";
import { MockLLMClient } from "@/lib/platform/llm";
import type { DetectionReport, Issue } from "./types";

function makeIssue(over: Partial<Issue>): Issue {
  return {
    id: "I1",
    detector: "D4_vague_word",
    severity: "low",
    scope: "single",
    affected_seqs: [1],
    evidence: "...",
    message: "使用了模糊词「适当」",
    ...over,
  };
}

function makeReport(issues: Issue[]): DetectionReport {
  return {
    project_name: "测试",
    global_warnings: issues.filter((i) => i.scope === "cross"),
    requirement_groups: [
      {
        seq: 1,
        name: "需求 1",
        issues: issues.filter((i) => i.scope === "single"),
        severity_counts: { high: 0, mid: 0, low: 0 },
      },
    ],
    meta: {
      total_issues: issues.length,
      severity_counts: { high: 0, mid: 0, low: 0 },
      elapsed_ms: 0,
      llm_calls: 0,
      detector_versions: {} as never,
    },
  };
}

describe("rewriter Stage 5", () => {
  it("无 issues → 不调 LLM,直接返回", async () => {
    const llm = new MockLLMClient([]);
    const rep = makeReport([]);
    await applyRewrites(rep, llm);
    expect(rep.global_warnings.length).toBe(0);
  });

  it("单 issue → 调一次 LLM,suggestion 写入 in-place", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "rewrite",
        respond: () => ({
          text: "{}",
          json: { suggestions: [{ id: "I1", suggestion: "请把'适当'改为具体数值" }] },
        }),
      },
    ]);
    const issues = [makeIssue({ id: "I1" })];
    const rep = makeReport(issues);
    await applyRewrites(rep, llm);
    expect(rep.requirement_groups[0].issues[0].suggestion).toBe(
      "请把'适当'改为具体数值"
    );
  });

  it("多 issue 按 BATCH_SIZE 打包(5-10 条 → 1 次)", async () => {
    let callCount = 0;
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "rewrite",
        respond: (o) => {
          callCount++;
          const ids = (o.user.match(/"id":\s*"([^"]+)"/g) ?? []).map((m) =>
            m.match(/"([^"]+)"$/)![1]
          );
          return {
            text: "{}",
            json: { suggestions: ids.map((id) => ({ id, suggestion: `fix ${id}` })) },
          };
        },
      },
    ]);
    const issues = Array.from({ length: 7 }, (_, i) => makeIssue({ id: `I${i + 1}` }));
    const rep = makeReport(issues);
    await applyRewrites(rep, llm);
    expect(callCount).toBe(1);
    for (const i of rep.requirement_groups[0].issues) {
      expect(i.suggestion).toBe(`fix ${i.id}`);
    }
  });

  it("12 issues → 调 2 次(BATCH_SIZE=10)", async () => {
    let callCount = 0;
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "rewrite",
        respond: (o) => {
          callCount++;
          const ids = (o.user.match(/"id":\s*"([^"]+)"/g) ?? []).map((m) =>
            m.match(/"([^"]+)"$/)![1]
          );
          return {
            text: "{}",
            json: { suggestions: ids.map((id) => ({ id, suggestion: `fix ${id}` })) },
          };
        },
      },
    ]);
    const issues = Array.from({ length: 12 }, (_, i) => makeIssue({ id: `I${i + 1}` }));
    const rep = makeReport(issues);
    await applyRewrites(rep, llm);
    expect(callCount).toBe(2);
  });

  it("global_warnings(scope=cross)也写入 suggestion", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "rewrite",
        respond: () => ({
          text: "{}",
          json: { suggestions: [{ id: "G1", suggestion: "统一术语" }] },
        }),
      },
    ]);
    const cross = makeIssue({ id: "G1", scope: "cross", detector: "D2_term_drift" });
    const rep = makeReport([cross]);
    await applyRewrites(rep, llm);
    expect(rep.global_warnings[0].suggestion).toBe("统一术语");
  });

  it("LLM 缺漏部分 id → 已命中的写入,缺漏的不动", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "rewrite",
        respond: () => ({
          text: "{}",
          json: { suggestions: [{ id: "I1", suggestion: "ok" }] },
        }),
      },
    ]);
    const issues = [makeIssue({ id: "I1" }), makeIssue({ id: "I2" })];
    const rep = makeReport(issues);
    await applyRewrites(rep, llm);
    expect(rep.requirement_groups[0].issues[0].suggestion).toBe("ok");
    expect(rep.requirement_groups[0].issues[1].suggestion).toBeUndefined();
  });

  it("LLM 抛错 → 整批 issue 不写 suggestion(降级,不抛错让上层挂)", async () => {
    const llm = new MockLLMClient([]);
    const rep = makeReport([makeIssue({ id: "I1" })]);
    await applyRewrites(rep, llm);
    expect(rep.requirement_groups[0].issues[0].suggestion).toBeUndefined();
  });

  it("REWRITER_SYSTEM_PROMPT 含批量结构说明", () => {
    expect(REWRITER_SYSTEM_PROMPT).toContain("suggestions");
    expect(REWRITER_SYSTEM_PROMPT).toContain("id");
  });

  it("BATCH_SIZE 在 5-10 范围", () => {
    expect(BATCH_SIZE).toBeGreaterThanOrEqual(5);
    expect(BATCH_SIZE).toBeLessThanOrEqual(10);
  });
});
