// lib/domain/detectors/index.test.ts
import { describe, it, expect } from "vitest";
import { runCodeDetectors } from "./index";
import type { Requirement } from "../types";
import type { D4VagueWordDict, D6DeviceDict, D7PlatformDict, D10EmptyReasonDict } from "./types";

const stubDicts = {
  d4: { words: ["适当", "尽快"] } as D4VagueWordDict,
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

  it("issue id 全局唯一", async () => {
    const reqs: Requirement[] = [
      baseReq({ seq: 1, description: "适当", reason: "" }),
      baseReq({ seq: 2, description: "适当", reason: "" }),
    ];
    const issues = await runCodeDetectors(reqs, stubDicts);
    const ids = issues.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
