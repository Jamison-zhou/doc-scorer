// lib/domain/detectors/d3_closedLoop.test.ts
import { describe, it, expect } from "vitest";
import { runD3OnRequirement, runD3Batch, D3_SYSTEM_PROMPT } from "./d3_closedLoop";
import { MockLLMClient } from "@/lib/platform/llm";
import type { Requirement } from "../types";

const baseReq = (over: Partial<Requirement>): Requirement => ({
  seq: 1, name: "", platforms: [], description: "", reason: "",
  ...over,
});

describe("D3 LLM detector", () => {
  it("LLM 返回 closed_loop=false → 报 1 条 high issue", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d3",
        respond: () => ({
          text: "{}",
          json: { closed_loop: false, missing_aspects: ["actor", "trigger"], evidence: "未说明谁触发" },
        }),
      },
    ]);
    const issues = await runD3OnRequirement(baseReq({ seq: 5, description: "系统自动审批" }), llm);
    expect(issues.length).toBe(1);
    expect(issues[0].detector).toBe("D3_closed_loop");
    expect(issues[0].severity).toBe("high");
    expect(issues[0].scope).toBe("single");
    expect(issues[0].affected_seqs).toEqual([5]);
    // 改写后:aspects 翻译成中文标签
    expect(issues[0].message).toContain("谁来操作");
    expect(issues[0].message).toContain("什么时候触发");
  });

  it("LLM 返回 closed_loop=true → 不报", async () => {
    const llm = new MockLLMClient([
      { match: (o) => o.traceContext?.stage === "d3",
        respond: () => ({ text: "{}", json: { closed_loop: true, missing_aspects: [], evidence: "" } }) },
    ]);
    const issues = await runD3OnRequirement(baseReq({ description: "完整需求" }), llm);
    expect(issues).toEqual([]);
  });

  it("LLM 返回非 JSON → 抛错(让上层处理)", async () => {
    const llm = new MockLLMClient([
      { match: (o) => o.traceContext?.stage === "d3",
        respond: () => ({ text: "non-json", json: undefined }) },
    ]);
    await expect(runD3OnRequirement(baseReq({ description: "..." }), llm)).rejects.toThrow();
  });

  it("D3_SYSTEM_PROMPT 常量稳定(快照)", () => {
    expect(D3_SYSTEM_PROMPT).toContain("逻辑闭环");
    expect(D3_SYSTEM_PROMPT).toContain("谁触发");
    expect(D3_SYSTEM_PROMPT).toContain("closed_loop");
  });

  it("D3 user prompt 含 seq/name/description/reason", async () => {
    let captured: string | undefined;
    const llm = new MockLLMClient([
      { match: (o) => o.traceContext?.stage === "d3",
        respond: (o) => { captured = o.user; return { text: "{}", json: { closed_loop: true, missing_aspects: [], evidence: "" } }; } },
    ]);
    await runD3OnRequirement(
      baseReq({ seq: 8, name: "新增订单", description: "用户提交", reason: "便于跟踪" }),
      llm
    );
    expect(captured).toContain("8");
    expect(captured).toContain("新增订单");
    expect(captured).toContain("用户提交");
    expect(captured).toContain("便于跟踪");
  });

  it("runD3Batch 并行跑 N 条需求", async () => {
    const llm = new MockLLMClient([
      { match: (o) => o.traceContext?.stage === "d3" && o.user.includes("seq=1"),
        respond: () => ({ text: "{}", json: { closed_loop: false, missing_aspects: ["result"], evidence: "" } }) },
      { match: (o) => o.traceContext?.stage === "d3" && o.user.includes("seq=2"),
        respond: () => ({ text: "{}", json: { closed_loop: true, missing_aspects: [], evidence: "" } }) },
    ]);
    const reqs = [baseReq({ seq: 1, description: "..." }), baseReq({ seq: 2, description: "..." })];
    const issues = await runD3Batch(reqs, llm);
    expect(issues.length).toBe(1);
    expect(issues[0].affected_seqs).toEqual([1]);
  });

  it("runD3Batch 单条失败不影响其他(降级:跳过失败的)", async () => {
    const llm = new MockLLMClient([
      { match: (o) => o.user.includes("seq=1"),
        respond: () => ({ text: "non-json" }) },
      { match: (o) => o.user.includes("seq=2"),
        respond: () => ({ text: "{}", json: { closed_loop: false, missing_aspects: ["actor"], evidence: "" } }) },
    ]);
    const reqs = [baseReq({ seq: 1, description: "..." }), baseReq({ seq: 2, description: "..." })];
    const issues = await runD3Batch(reqs, llm);
    expect(issues.length).toBe(1);
    expect(issues[0].affected_seqs).toEqual([2]);
  });

  it("temperature=0(确定性)", async () => {
    let capturedTemp: number | undefined;
    const llm = new MockLLMClient([
      { match: () => true,
        respond: () => ({ text: "{}", json: { closed_loop: true, missing_aspects: [], evidence: "" } }) },
    ]);
    const orig = llm.call.bind(llm);
    llm.call = async (opts) => {
      capturedTemp = opts.temperature;
      return orig(opts);
    };
    await runD3OnRequirement(baseReq({ description: "..." }), llm);
    expect(capturedTemp).toBe(0);
  });
});
