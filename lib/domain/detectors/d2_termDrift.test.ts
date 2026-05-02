// lib/domain/detectors/d2_termDrift.test.ts
import { describe, it, expect } from "vitest";
import { extractCandidateNouns, detectD2TermDrift } from "./d2_termDrift";
import type { Requirement } from "../types";
import type { D2TermDriftDict } from "./types";

const dict: D2TermDriftDict = {
  synonym_pairs: [
    { a: "用户", b: "人员", mode: "equivalent" },
    { a: "订单", b: "工单", mode: "equivalent" },
    { a: "管理员", b: "管理者", mode: "ignore_drift" },
  ],
  noise_blacklist: ["使用", "进行", "需要", "可以", "包括", "或者", "系统", "功能", "管理"],
};

const req = (seq: number, text: string): Requirement => ({
  seq, name: "", platforms: [], description: text, reason: "",
});

describe("D2 候选抽取", () => {
  it("提取 2-6 字中文连续片段,排除数字英文（注意 ≥2 次出现要求）", () => {
    const cands = extractCandidateNouns(
      ["用户登录页面 abc123", "用户登录功能 def456"],
      dict
    );
    expect(cands.has("用户登录")).toBe(true);
    expect(cands.has("abc123")).toBe(false);
    expect(cands.has("登录")).toBe(false);
  });

  it("黑名单词被过滤掉", () => {
    const cands = extractCandidateNouns(["使用系统进行管理", "使用系统进行管理"], dict);
    expect(cands.has("使用")).toBe(false);
    expect(cands.has("系统")).toBe(false);
  });

  it("频次 < 2 的候选被过滤", () => {
    const cands = extractCandidateNouns(["用户类别只出现一次"], dict);
    expect(cands.has("用户类别")).toBe(false);
  });

  it("频次 ≥ 2 的候选保留", () => {
    const cands = extractCandidateNouns(
      ["用户类别管理", "新增用户类别"],
      dict
    );
    expect(cands.has("用户类别")).toBe(true);
  });
});

describe("D2 完整算法", () => {
  it("公共后缀漂移:'用户类别' vs '人员类别' 跨需求 → 报", () => {
    const reqs = [
      req(3, "新增用户类别"),
      req(3, "用户类别管理"),
      req(7, "维护人员类别"),
      req(7, "人员类别配置"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.length).toBeGreaterThanOrEqual(1);
    const drift = issues.find((i) =>
      i.evidence.includes("用户类别") && i.evidence.includes("人员类别")
    );
    expect(drift).toBeDefined();
    expect(drift!.scope).toBe("cross");
    expect(drift!.detector).toBe("D2_term_drift");
    expect(drift!.severity).toBe("mid");
    expect(new Set(drift!.affected_seqs)).toEqual(new Set([3, 7]));
  });

  it("公共前缀漂移:'订单状态' vs '订单状况' → 报(同义词字典命中)", () => {
    const reqs = [
      req(1, "订单状态查询"),
      req(2, "订单状态显示"),
      req(5, "订单状况报表"),
      req(5, "订单状况筛选"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    const hit = issues.find(
      (i) => i.evidence.includes("订单状态") && i.evidence.includes("订单状况")
    );
    expect(hit).toBeDefined();
  });

  it("编辑距离 1:'订单' vs '工单' 通过 synonym_pairs 命中", () => {
    const reqs = [
      req(1, "订单管理"),
      req(2, "订单流程"),
      req(3, "工单流程"),
      req(3, "工单分配"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.some((i) => i.evidence.includes("订单") && i.evidence.includes("工单"))).toBe(true);
  });

  it("过滤误报:两词都在同一条需求 → 不报", () => {
    const reqs = [
      req(1, "用户类别和人员类别都要"),
      req(1, "用户类别和人员类别都要"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.length).toBe(0);
  });

  it("过滤误报:词分布的需求数 < 2 → 不报", () => {
    const reqs = [
      req(1, "用户类别"),
      req(1, "用户类别"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.filter((i) => i.evidence.includes("用户类别")).length).toBe(0);
  });

  it("黑名单同义对(管理员/管理者)→ 不报", () => {
    const reqs = [
      req(1, "管理员审批"),
      req(2, "管理员配置"),
      req(3, "管理者审批"),
      req(4, "管理者配置"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(
      issues.some((i) => i.evidence.includes("管理员") && i.evidence.includes("管理者"))
    ).toBe(false);
  });

  it("affected_seqs 含两词分布的全部需求", () => {
    const reqs = [
      req(2, "用户类别一"),
      req(3, "用户类别二"),
      req(7, "人员类别一"),
      req(8, "人员类别二"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    const drift = issues.find(
      (i) => i.evidence.includes("用户类别") && i.evidence.includes("人员类别")
    );
    expect(drift).toBeDefined();
    expect(new Set(drift!.affected_seqs).size).toBeGreaterThanOrEqual(2);
  });

  it("国电南瑞已知 case:'用户类别' vs '人员类别' 命中", () => {
    const reqs = [
      req(3, "维护用户类别字典"),
      req(3, "用户类别用于权限分配"),
      req(7, "新增人员类别"),
      req(7, "人员类别影响审批流"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.length).toBeGreaterThanOrEqual(1);
  });
});
