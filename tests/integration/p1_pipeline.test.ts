// tests/integration/p1_pipeline.test.ts
import { describe, it, expect } from "vitest";
import { extractDocument } from "@/lib/domain/extractor";
import { runCodeDetectors } from "@/lib/domain/detectors";
import { aggregateReport } from "@/lib/domain/aggregator";
import { MockLLMClient } from "@/lib/platform/llm";
import type { ExtractedDoc, Requirement } from "@/lib/domain/types";

const FIXTURE_REQS: Requirement[] = [
  {
    seq: 1,
    name: "用户登录",
    platforms: ["web"],
    description: "管理员通过后台登录系统",
    reason: "客户要求", // D10 触发
  },
  {
    seq: 2,
    name: "支持 200 个人在线",     // D1 触发: 200 人 vs 200 条
    platforms: ["web"],
    description: "处理 200 条订单并发",
    reason: "为减少财务核账的工作量",
  },
  {
    seq: 3,
    name: "视频监控",
    platforms: ["device"],         // D6 触发
    description: "通过摄像头实现监控",
    reason: "为满足食堂出入口的安防与人员流动管控需求", // ≥ 8 字，避免误触 D10
  },
  {
    seq: 4,
    name: "需求统计",
    platforms: ["web"],
    description: "适当优化数据统计响应",  // D4 触发
    reason: "便于运营查看趋势报表",
  },
];

const mockExtracted: ExtractedDoc = {
  project_name: "测试项目",
  delivery_date: "2026-12-31",
  requirements: FIXTURE_REQS,
};

describe("P1 端到端流水线（mock LLM）", () => {
  it("rawText → DetectionReport，包含 D1/D4/D6/D10 issues", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "extract",
        respond: () => ({ text: JSON.stringify(mockExtracted), json: mockExtracted }),
      },
    ]);

    const start = Date.now();
    const doc = await extractDocument("一些原始文本", llm);
    const issues = await runCodeDetectors(doc.requirements, {
      d2: {
        synonym_pairs: [],
        noise_blacklist: ["使用", "系统"],
      },
      d4: { words: ["适当", "尽快", "相关"] },
      d5: {
        empty_data_keywords: ["为空"],
        failure_keywords: ["失败"],
        concurrency_keywords: ["幂等"],
        read_verbs: ["查询"],
        write_verbs: ["保存"],
        multiuser_indicators: ["多用户"],
      },
      d6: {
        device_keywords: ["摄像头", "电子秤", "扫码枪"],
        model_patterns: ["[A-Z]{2,}\\-?\\d{3,}", "v?\\d+\\.\\d+"],
      },
      d7: {
        keyword_to_platform: [
          { keyword: "后台", expected_platform: "web" as const },
        ],
      },
      d10: {
        blacklist_phrases: ["客户要求", "提升体验"],
        thresholds: { min_reason_length: 8, min_residual_length: 5 },
      },
    });
    const report = aggregateReport(doc, issues, {
      llm_calls: 1,
      elapsed_ms: Date.now() - start,
    });

    // 4 个 detector 至少各报 1 条
    const detectorTypes = new Set(issues.map((i) => i.detector));
    expect(detectorTypes.has("D1_numeric_consistency")).toBe(true);
    expect(detectorTypes.has("D4_vague_word")).toBe(true);
    expect(detectorTypes.has("D6_device_spec")).toBe(true);
    expect(detectorTypes.has("D10_empty_reason")).toBe(true);

    // 聚合结构正确
    expect(report.requirement_groups).toHaveLength(4);
    expect(report.global_warnings).toEqual([]); // P1 无 cross detector
    expect(report.meta.total_issues).toBeGreaterThanOrEqual(4);
    expect(report.meta.llm_calls).toBe(1);

    // seq=2 应至少有 1 条 high（D1）
    const seq2 = report.requirement_groups.find((g) => g.seq === 2)!;
    expect(seq2.severity_counts.high).toBeGreaterThanOrEqual(1);
  });

  it("流水线确定性：相同输入跑两次结果完全一致（issues 数 + ids）", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "extract",
        respond: () => ({ text: JSON.stringify(mockExtracted), json: mockExtracted }),
      },
    ]);

    const dicts = {
      d2: {
        synonym_pairs: [],
        noise_blacklist: ["使用", "系统"],
      },
      d4: { words: ["适当"] },
      d5: {
        empty_data_keywords: ["为空"],
        failure_keywords: ["失败"],
        concurrency_keywords: ["幂等"],
        read_verbs: ["查询"],
        write_verbs: ["保存"],
        multiuser_indicators: ["多用户"],
      },
      d6: { device_keywords: ["摄像头"], model_patterns: ["[A-Z]{2,}\\-?\\d{3,}"] },
      d7: { keyword_to_platform: [{ keyword: "后台", expected_platform: "web" as const }] },
      d10: { blacklist_phrases: ["客户要求"], thresholds: { min_reason_length: 8, min_residual_length: 5 } },
    };

    const doc1 = await extractDocument("text", llm);
    const issues1 = await runCodeDetectors(doc1.requirements, dicts);

    const doc2 = await extractDocument("text", llm);
    const issues2 = await runCodeDetectors(doc2.requirements, dicts);

    expect(issues1.length).toBe(issues2.length);
    expect(issues1.map((i) => i.id).sort()).toEqual(issues2.map((i) => i.id).sort());
  });
});
