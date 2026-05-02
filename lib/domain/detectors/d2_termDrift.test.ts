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
