import { describe, it, expect } from "vitest";
import {
  validateIssues,
  rescoreAfterValidation,
  gradeFromScore,
} from "./validateIssue";
import type { Issue, Requirement } from "./types";

const mkIssue = (overrides: Partial<Issue>): Issue => ({
  seq: 1,
  type: "ambiguity",
  priority: "高",
  quote: "",
  problem: "",
  rewrite: "",
  ...overrides,
});

const mkReq = (seq: number, description: string, reason = ""): Requirement => ({
  seq,
  name: `R${seq}`,
  platforms: [],
  description,
  reason,
});

describe("validateIssues — #5 闭集模糊词", () => {
  it("命中 24 词清单 → 保留", () => {
    const issues = [mkIssue({ checklist_item: "#5", quote: "处理一些数据" })];
    const { kept, dropped } = validateIssues(issues, []);
    expect(kept).toHaveLength(1);
    expect(dropped).toHaveLength(0);
  });

  it("不在清单内（如'硬性要求'） → 剔除", () => {
    const issues = [mkIssue({ checklist_item: "#5", quote: "这是硬性要求" })];
    const { kept, dropped } = validateIssues(issues, []);
    expect(kept).toHaveLength(0);
    expect(dropped).toHaveLength(1);
    expect(dropped[0].reason).toMatch(/闭集/);
  });

  it("不在清单内（如'每个'/'快速知道'）→ 剔除", () => {
    const issues = [
      mkIssue({ checklist_item: "#5", quote: "每个原料" }),
      mkIssue({ checklist_item: "#5", quote: "快速知道" }),
    ];
    const { kept, dropped } = validateIssues(issues, []);
    expect(kept).toHaveLength(0);
    expect(dropped).toHaveLength(2);
  });
});

describe("validateIssues — #7 数据空处理", () => {
  it("description 已含'为空' → 剔除", () => {
    const reqs = [mkReq(1, "若字段为空时显示 N/A")];
    const issues = [mkIssue({ checklist_item: "#7", seq: 1 })];
    const { kept, dropped } = validateIssues(issues, reqs);
    expect(kept).toHaveLength(0);
    expect(dropped[0].reason).toMatch(/已在原文覆盖/);
  });

  it("description 未提及 → 保留", () => {
    const reqs = [mkReq(1, "用户输入数据并提交")];
    const issues = [mkIssue({ checklist_item: "#7", seq: 1 })];
    const { kept } = validateIssues(issues, reqs);
    expect(kept).toHaveLength(1);
  });
});

describe("validateIssues — #8 失败处理", () => {
  it("含'失败'+'重试' → 剔除", () => {
    const reqs = [mkReq(1, "若打印失败自动重试一次")];
    const issues = [mkIssue({ checklist_item: "#8", seq: 1 })];
    const { kept, dropped } = validateIssues(issues, reqs);
    expect(kept).toHaveLength(0);
    expect(dropped[0].reason).toMatch(/失败处理/);
  });
});

describe("validateIssues — #11 设备型号", () => {
  it("含具体型号（ESC/POS） → 剔除", () => {
    const reqs = [mkReq(1, "支持 ESC/POS 协议打印机")];
    const issues = [mkIssue({ checklist_item: "#11", seq: 1 })];
    const { kept, dropped } = validateIssues(issues, reqs);
    expect(kept).toHaveLength(0);
  });

  it("含'固件版本' → 剔除", () => {
    const reqs = [mkReq(1, "固件版本：v1.2.3")];
    const issues = [mkIssue({ checklist_item: "#11", seq: 1 })];
    const { kept } = validateIssues(issues, reqs);
    expect(kept).toHaveLength(0);
  });

  it("无型号信息 → 保留", () => {
    const reqs = [mkReq(1, "用打印机打印标签")];
    const issues = [mkIssue({ checklist_item: "#11", seq: 1 })];
    const { kept } = validateIssues(issues, reqs);
    expect(kept).toHaveLength(1);
  });
});

describe("validateIssues — 无 checklist_item 字段", () => {
  it("没字段 → 保留（向后兼容）", () => {
    const issues = [mkIssue({ quote: "硬性要求" })]; // no checklist_item
    const { kept } = validateIssues(issues, []);
    expect(kept).toHaveLength(1);
  });
});

describe("validateIssues — 其他清单项", () => {
  it("#1 #2 #3 #4 #6 #10 #12 #13 #G #H... 一律保留", () => {
    const issues: Issue[] = [
      mkIssue({ checklist_item: "#1" }),
      mkIssue({ checklist_item: "#2" }),
      mkIssue({ checklist_item: "#10" }),
      mkIssue({ checklist_item: "#13" }),
      mkIssue({ checklist_item: "#G" }),
    ];
    const { kept } = validateIssues(issues, []);
    expect(kept).toHaveLength(5);
  });
});

describe("rescoreAfterValidation", () => {
  it("无剔除 → 分数不变", () => {
    expect(rescoreAfterValidation(40, [])).toBe(40);
  });

  it("剔除 1 高 + 1 中 → +5+3 = +8", () => {
    const dropped = [
      { issue: mkIssue({ priority: "高" }), reason: "" },
      { issue: mkIssue({ priority: "中" }), reason: "" },
    ];
    expect(rescoreAfterValidation(40, dropped)).toBe(48);
  });

  it("不超过 100 上限", () => {
    const dropped = Array.from({ length: 30 }, () => ({
      issue: mkIssue({ priority: "高" }),
      reason: "",
    }));
    expect(rescoreAfterValidation(95, dropped)).toBe(100);
  });
});

describe("gradeFromScore", () => {
  it("90+ → S 优秀", () => {
    expect(gradeFromScore(95)).toEqual({ grade: "S", grade_label: "优秀" });
  });
  it("75-89 → A 良好", () => {
    expect(gradeFromScore(82)).toEqual({ grade: "A", grade_label: "良好" });
  });
  it("60-74 → B 及格", () => {
    expect(gradeFromScore(70)).toEqual({ grade: "B", grade_label: "及格" });
  });
  it("<60 → C 不合格", () => {
    expect(gradeFromScore(45)).toEqual({ grade: "C", grade_label: "不合格" });
  });
});
