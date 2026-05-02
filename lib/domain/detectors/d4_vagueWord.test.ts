// lib/domain/detectors/d4_vagueWord.test.ts
import { describe, it, expect } from "vitest";
import { detectD4VagueWord } from "./d4_vagueWord";
import type { Requirement } from "../types";
import type { D4VagueWordDict } from "./types";

const dict: D4VagueWordDict = {
  words: ["一些", "适当", "尽快", "相关", "若干", "合理"],
};

const baseReq = (over: Partial<Requirement>): Requirement => ({
  seq: 1,
  name: "",
  platforms: [],
  description: "",
  reason: "",
  ...over,
});

describe("D4 模糊词", () => {
  it("description 含'适当' → 报低", () => {
    const req = baseReq({ description: "系统应适当优化响应速度" });
    const issues = detectD4VagueWord(req, dict);
    expect(issues.length).toBeGreaterThanOrEqual(1);
    expect(issues[0].severity).toBe("low");
    expect(issues[0].detector).toBe("D4_vague_word");
  });

  it("name + description + reason 各含一处 → 报 3 条", () => {
    const req = baseReq({
      name: "适当优化",
      description: "尽快完成相关功能",
      reason: "提升体验",
    });
    const issues = detectD4VagueWord(req, dict);
    // "适当" + "尽快" + "相关" = 3
    expect(issues).toHaveLength(3);
  });

  it("白名单：'适当延长 30 秒' → 不报", () => {
    const req = baseReq({ description: "适当延长 30 秒后重试" });
    const issues = detectD4VagueWord(req, dict);
    expect(issues).toHaveLength(0);
  });

  it("白名单：'尽快' 后无数字 → 报", () => {
    const req = baseReq({ description: "尽快响应用户" });
    const issues = detectD4VagueWord(req, dict);
    expect(issues).toHaveLength(1);
  });

  it("无模糊词 → 不报", () => {
    const req = baseReq({ description: "管理员在 30 秒内审批订单" });
    const issues = detectD4VagueWord(req, dict);
    expect(issues).toHaveLength(0);
  });

  it("同一字段命中两次同一词 → 报两条（不去重）", () => {
    const req = baseReq({ description: "适当处理，适当响应" });
    const issues = detectD4VagueWord(req, dict);
    expect(issues).toHaveLength(2);
  });

  it("跨需求边界：affected_seqs 仅含本需求", () => {
    const req = baseReq({ seq: 5, description: "适当处理" });
    const issues = detectD4VagueWord(req, dict);
    expect(issues[0].affected_seqs).toEqual([5]);
    expect(issues[0].scope).toBe("single");
  });

  it("evidence 截前后 10 字", () => {
    const req = baseReq({ description: "前面文字AAA适当后面文字BBB" });
    const issues = detectD4VagueWord(req, dict);
    expect(issues[0].evidence).toContain("适当");
    expect(issues[0].evidence.length).toBeLessThanOrEqual(50);
  });
});
