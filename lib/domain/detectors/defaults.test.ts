// lib/domain/detectors/defaults.test.ts
//
// 烟雾测试:验证 DEFAULT_DICTS 形状正确(P1 Plan Task 16 seedDictionaries 同源).
import { describe, it, expect } from "vitest";
import {
  DEFAULT_DICTS,
  DEFAULT_D2_DICT,
  DEFAULT_D4_DICT,
  DEFAULT_D5_DICT,
  DEFAULT_D6_DICT,
  DEFAULT_D7_DICT,
  DEFAULT_D10_DICT,
} from "./defaults";

describe("DEFAULT_DICTS shape (Task 20a — 与 prisma/seed.ts 同源)", () => {
  it("D2: ≥8 同义词对(含 v2 治理新增 ignore_drift) + ~40 噪声词", () => {
    expect(DEFAULT_D2_DICT.synonym_pairs.length).toBeGreaterThanOrEqual(8);
    expect(DEFAULT_D2_DICT.noise_blacklist.length).toBeGreaterThanOrEqual(35);
    expect(DEFAULT_D2_DICT.synonym_pairs[0]).toMatchObject({ a: "用户", b: "人员", mode: "equivalent" });
    // v2 治理：核心 equivalent 与 ignore_drift 兜底对应都存在
    const pairs = DEFAULT_D2_DICT.synonym_pairs;
    expect(pairs.some((p) => p.a === "用户" && p.b === "人员" && p.mode === "equivalent")).toBe(true);
    expect(pairs.some((p) => (p.a === "导入" && p.b === "导出") || (p.a === "导出" && p.b === "导入"))).toBe(true);
    expect(pairs.some((p) => p.mode === "ignore_drift" && p.a === "设置" && p.b === "配置")).toBe(true);
  });

  it("D4: 24 模糊词", () => {
    expect(DEFAULT_D4_DICT.words.length).toBe(24);
    expect(DEFAULT_D4_DICT.words).toContain("适当");
    expect(DEFAULT_D4_DICT.words).toContain("尽快");
  });

  it("D5: 6 个 keyword 数组(empty/failure/concurrency/read/write/multiuser)", () => {
    expect(DEFAULT_D5_DICT.empty_data_keywords.length).toBe(8);
    expect(DEFAULT_D5_DICT.failure_keywords.length).toBe(7);
    expect(DEFAULT_D5_DICT.concurrency_keywords.length).toBe(6);
    expect(DEFAULT_D5_DICT.read_verbs.length).toBe(8);
    expect(DEFAULT_D5_DICT.write_verbs.length).toBe(9);
    expect(DEFAULT_D5_DICT.multiuser_indicators.length).toBe(4);
  });

  it("D6: 21 设备词 + 2 model_patterns（Phase G 加 摄像机/网络摄像机）", () => {
    expect(DEFAULT_D6_DICT.device_keywords.length).toBe(21);
    expect(DEFAULT_D6_DICT.model_patterns.length).toBe(2);
    expect(DEFAULT_D6_DICT.device_keywords).toContain("摄像机");
    expect(DEFAULT_D6_DICT.device_keywords).toContain("网络摄像机");
  });

  it("D7: 14 平台关键词", () => {
    expect(DEFAULT_D7_DICT.keyword_to_platform.length).toBe(14);
    expect(DEFAULT_D7_DICT.keyword_to_platform.some((e) => e.expected_platform === "web")).toBe(true);
    expect(DEFAULT_D7_DICT.keyword_to_platform.some((e) => e.expected_platform === "device")).toBe(true);
  });

  it("D10: 16 黑名单短语 + 阈值", () => {
    expect(DEFAULT_D10_DICT.blacklist_phrases.length).toBe(16);
    expect(DEFAULT_D10_DICT.thresholds).toEqual({ min_reason_length: 8, min_residual_length: 5 });
  });

  it("DEFAULT_DICTS 聚合形状对齐 CodeDetectorDicts", () => {
    expect(DEFAULT_DICTS.d2).toBe(DEFAULT_D2_DICT);
    expect(DEFAULT_DICTS.d4).toBe(DEFAULT_D4_DICT);
    expect(DEFAULT_DICTS.d5).toBe(DEFAULT_D5_DICT);
    expect(DEFAULT_DICTS.d6).toBe(DEFAULT_D6_DICT);
    expect(DEFAULT_DICTS.d7).toBe(DEFAULT_D7_DICT);
    expect(DEFAULT_DICTS.d10).toBe(DEFAULT_D10_DICT);
  });
});
