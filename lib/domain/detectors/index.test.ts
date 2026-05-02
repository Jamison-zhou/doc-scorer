// lib/domain/detectors/index.test.ts
import { describe, it, expect } from "vitest";
import { runCodeDetectors } from "./index";
import type { Requirement } from "../types";
import type { D2TermDriftDict, D4VagueWordDict, D5BoundaryDict, D6DeviceDict, D7PlatformDict, D10EmptyReasonDict } from "./types";

const stubDicts = {
  d2: {
    synonym_pairs: [{ a: "用户", b: "人员", mode: "equivalent" }],
    noise_blacklist: ["使用", "系统"],
  } as D2TermDriftDict,
  d4: { words: ["适当", "尽快"] } as D4VagueWordDict,
  d5: {
    empty_data_keywords: ["为空", "占位"],
    failure_keywords: ["失败", "重试"],
    concurrency_keywords: ["并发", "幂等"],
    read_verbs: ["查询"],
    write_verbs: ["保存"],
    multiuser_indicators: ["多用户"],
  } as D5BoundaryDict,
  d6: { device_keywords: ["摄像头"], model_patterns: ["[A-Z]{2,}\\-?\\d{3,}"] } as D6DeviceDict,
  d7: {
    keyword_to_platform: [
      { keyword: "后台", expected_platform: "web" as const },
    ],
  } as D7PlatformDict,
  d10: { blacklist_phrases: ["客户要求"], thresholds: { min_reason_length: 8, min_residual_length: 5 } } as D10EmptyReasonDict,
};

const baseReq = (over: Partial<Requirement>): Requirement => ({
  seq: 1, name: "", platforms: [], description: "", reason: "",
  ...over,
});

describe("detectors/index — runCodeDetectors", () => {
  it("空 requirements → 空 issues", async () => {
    const issues = await runCodeDetectors([], stubDicts);
    expect(issues).toEqual([]);
  });

  it("5 个 detector 同时跑，issues 合并", async () => {
    const reqs: Requirement[] = [
      baseReq({
        seq: 1,
        name: "支持 200 人",                    // D1 触发: 200 人 vs 200 条
        description: "处理 200 条订单",          // 同时 D4 不触发
        reason: "客户要求",                      // D10 触发
      }),
      baseReq({
        seq: 2,
        platforms: ["device"],
        description: "通过摄像头识别",            // D6 触发
        reason: "为减少财务核账时间",
      }),
      baseReq({
        seq: 3,
        description: "适当优化响应",              // D4 触发
        reason: "为减少财务核账时间",
      }),
      baseReq({
        seq: 4,
        description: "在后台管理用户",            // D7 触发
        platforms: [],
      }),
    ];
    const issues = await runCodeDetectors(reqs, stubDicts);
    const detectorTypes = new Set(issues.map((i) => i.detector));
    expect(detectorTypes.has("D1_numeric_consistency")).toBe(true);
    expect(detectorTypes.has("D4_vague_word")).toBe(true);
    expect(detectorTypes.has("D6_device_spec")).toBe(true);
    expect(detectorTypes.has("D7_platform_consistency")).toBe(true);
    expect(detectorTypes.has("D10_empty_reason")).toBe(true);
  });

  it("D5 wire:查询无空数据处理 → 触发 D5", async () => {
    const reqs: Requirement[] = [baseReq({ seq: 1, description: "查询用户列表" })];
    const issues = await runCodeDetectors(reqs, stubDicts);
    expect(issues.some((i) => i.detector === "D5_boundary_handling")).toBe(true);
  });

  it("issue id 全局唯一", async () => {
    const reqs: Requirement[] = [
      baseReq({ seq: 1, description: "适当", reason: "" }),
      baseReq({ seq: 2, description: "适当", reason: "" }),
    ];
    const issues = await runCodeDetectors(reqs, stubDicts);
    const ids = issues.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("D2 跨需求漂移触发,scope=cross", async () => {
    const reqs: Requirement[] = [
      baseReq({ seq: 1, description: "用户类别配置" }),
      baseReq({ seq: 2, description: "用户类别新增" }),
      baseReq({ seq: 3, description: "人员类别管理" }),
      baseReq({ seq: 4, description: "人员类别审批" }),
    ];
    const issues = await runCodeDetectors(reqs, stubDicts);
    const d2 = issues.filter((i) => i.detector === "D2_term_drift");
    expect(d2.length).toBeGreaterThanOrEqual(1);
    expect(d2[0].scope).toBe("cross");
  });
});

import { runLLMDetectors } from "./index";
import { MockLLMClient } from "@/lib/platform/llm";

describe("runLLMDetectors(D3 编排)", () => {
  it("空 reqs → 空 issues,不调 LLM", async () => {
    const llm = new MockLLMClient([]);
    const issues = await runLLMDetectors([], llm);
    expect(issues).toEqual([]);
  });

  it("跑 D3 over N 条需求", async () => {
    const llm = new MockLLMClient([
      { match: (o) => o.traceContext?.stage === "d3",
        respond: (o) => ({
          text: "{}",
          json: o.user.includes("seq=2")
            ? { closed_loop: false, missing_aspects: ["actor"], evidence: "" }
            : { closed_loop: true, missing_aspects: [], evidence: "" },
        }) },
    ]);
    const reqs: Requirement[] = [
      baseReq({ seq: 1, description: "..." }),
      baseReq({ seq: 2, description: "..." }),
    ];
    const issues = await runLLMDetectors(reqs, llm);
    expect(issues.length).toBe(1);
    expect(issues[0].detector).toBe("D3_closed_loop");
  });
});
