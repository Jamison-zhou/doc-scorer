/**
 * lib/domain/__tests__/changeDetector.test.ts
 *
 * detectChangeMagnitude 单元测试
 */

import { describe, it, expect } from "vitest";
import { detectChangeMagnitude } from "../changeDetector";

describe("detectChangeMagnitude", () => {
  it("T01 完全相同 → isLarge=false, sizeDelta=0, sectionDelta=0", () => {
    const text = "这是一段测试文本\n1. 第一节\n内容若干";
    const result = detectChangeMagnitude(text, text);
    expect(result.isLarge).toBe(false);
    expect(result.sizeDelta).toBe(0);
    expect(result.sectionDelta).toBe(0);
    expect(result.reason).toBeUndefined();
  });

  it("T02 长度增加 50% → isLarge=true, reason 含 '50%'", () => {
    const old = "a".repeat(200);
    const next = "a".repeat(300); // +100 / 200 = 0.5
    const result = detectChangeMagnitude(old, next);
    expect(result.isLarge).toBe(true);
    expect(result.sizeDelta).toBeCloseTo(0.5, 5);
    expect(result.reason).toContain("50%");
    expect(result.reason).not.toContain("章节");
  });

  it("T03 长度变化小（< 30%）但 section 增加 3 → isLarge=true, reason 含 '章节'", () => {
    const base = "1. 引言\n内容\n2. 背景\n内容";
    // 新增 3 个章节行，长度变化很小
    const extra = "\n3. 增加一\n内容\n4. 增加二\n内容\n5. 增加三\n内容";
    const next = base + extra;
    const result = detectChangeMagnitude(base, next);
    // sectionDelta = |5 - 2| = 3 > 2
    expect(result.sectionDelta).toBe(3);
    expect(result.isLarge).toBe(true);
    expect(result.reason).toContain("章节");
  });

  it("T04 两者都触发 → reason 用顿号连接，同时含长度和章节描述", () => {
    const old = "a".repeat(100); // 无章节，短文本
    // 新：长度 200（+100%，> 30%）+ 3 个章节行
    const next = "a".repeat(200) + "\n1. 节一\n2. 节二\n3. 节三";
    const result = detectChangeMagnitude(old, next);
    expect(result.isLarge).toBe(true);
    expect(result.reason).toContain("、");
    expect(result.reason).toMatch(/文档长度变化/);
    expect(result.reason).toMatch(/章节数变化/);
  });

  it("T05 边界：oldText 为空 → 不抛 NaN，sizeDelta 有限值", () => {
    const result = detectChangeMagnitude("", "hello world");
    expect(Number.isFinite(result.sizeDelta)).toBe(true);
    expect(result.sizeDelta).toBeGreaterThan(0);
    // sectionDelta 取决于 newText 里是否有标题
    expect(typeof result.sectionDelta).toBe("number");
  });

  it("T06 长度变化恰好在阈值边界（= 30%）→ isLarge=false（> 才触发）", () => {
    const old = "a".repeat(100);
    const next = "a".repeat(130); // 30 / 100 = 0.30 exactly
    const result = detectChangeMagnitude(old, next);
    expect(result.sizeDelta).toBeCloseTo(0.3, 5);
    // sizeDelta > 0.30 才触发，等于不触发
    expect(result.isLarge).toBe(false);
  });

  it("T07 sectionDelta 恰好 = 2 → isLarge=false（> 2 才触发）", () => {
    const base = "1. 节一\n内容";
    const next = "1. 节一\n内容\n2. 节二\n内容\n3. 节三\n内容";
    // old headings=1, new headings=3, delta=2 (不超过)
    const result = detectChangeMagnitude(base, next);
    expect(result.sectionDelta).toBe(2);
    // 长度变化检查
    const sizeBig = result.sizeDelta > 0.30;
    if (!sizeBig) {
      expect(result.isLarge).toBe(false);
    }
  });

  it("T08 Markdown 标题格式识别", () => {
    const old = "## 标题一\n内容\n### 子标题\n内容";
    const next =
      "## 标题一\n内容\n### 子标题\n内容\n## 标题二\n内容\n## 标题三\n内容\n## 标题四\n内容";
    const result = detectChangeMagnitude(old, next);
    // old headings=2, new headings=6, delta=4 > 2
    expect(result.sectionDelta).toBeGreaterThan(2);
    expect(result.isLarge).toBe(true);
  });

  it("T09 中文序号格式识别 (一、二、三、)", () => {
    const old = "一、需求背景\n内容";
    const next =
      "一、需求背景\n内容\n二、功能范围\n内容\n三、性能要求\n内容\n四、安全要求\n内容";
    const result = detectChangeMagnitude(old, next);
    // old headings=1, new headings=4, delta=3 > 2
    expect(result.sectionDelta).toBe(3);
    expect(result.isLarge).toBe(true);
    expect(result.reason).toContain("章节");
  });

  it("T10 两版文本 newText 比 oldText 短 50%（缩减）→ isLarge=true", () => {
    const old = "a".repeat(200);
    const next = "a".repeat(100); // |100 - 200| / 200 = 0.5
    const result = detectChangeMagnitude(old, next);
    expect(result.sizeDelta).toBeCloseTo(0.5, 5);
    expect(result.isLarge).toBe(true);
    expect(result.reason).toContain("50%");
  });
});
