// lib/domain/detectors/d10_emptyReason.test.ts
import { describe, it, expect } from "vitest";
import { detectD10EmptyReason } from "./d10_emptyReason";
import type { Requirement } from "../types";
import type { D10EmptyReasonDict } from "./types";

const dict: D10EmptyReasonDict = {
  blacklist_phrases: ["客户要求", "提升体验", "领导要求", "方便用户"],
  thresholds: { min_reason_length: 8, min_residual_length: 5 },
};

const baseReq = (over: Partial<Requirement>): Requirement => ({
  seq: 1, name: "", platforms: [], description: "", reason: "",
  ...over,
});

describe("D10 业务背景空话", () => {
  it("reason 长度 < 8 → 报低", () => {
    const req = baseReq({ reason: "短" });
    const issues = detectD10EmptyReason(req, dict);
    expect(issues).toHaveLength(1);
    expect(issues[0].severity).toBe("low");
  });

  it("reason 全文等于黑名单短语 → 报", () => {
    const req = baseReq({ reason: "客户要求" });
    const issues = detectD10EmptyReason(req, dict);
    expect(issues).toHaveLength(1);
  });

  it("reason 含黑名单且去掉后剩余 < 5 → 报", () => {
    const req = baseReq({ reason: "客户要求啊" }); // 黑名单 4 字 + "啊" = 剩余 1 字
    const issues = detectD10EmptyReason(req, dict);
    expect(issues).toHaveLength(1);
  });

  it("reason 含黑名单但有其他实质信息 → 不报", () => {
    const req = baseReq({
      reason: "客户要求增加批量导出功能以便每月对账时核查 200+ 订单",
    });
    const issues = detectD10EmptyReason(req, dict);
    expect(issues).toHaveLength(0);
  });

  it("reason 无空话且长度 ≥ 8 → 不报", () => {
    const req = baseReq({
      reason: "为减少财务核账时的人工对账时间",
    });
    const issues = detectD10EmptyReason(req, dict);
    expect(issues).toHaveLength(0);
  });

  it("国电南瑞经典 case：reason='客户要求' → 报", () => {
    const req = baseReq({
      seq: 11,
      reason: "客户要求",
    });
    const issues = detectD10EmptyReason(req, dict);
    expect(issues).toHaveLength(1);
    expect(issues[0].affected_seqs).toEqual([11]);
  });

  it("evidence 含 reason 全文", () => {
    const req = baseReq({ reason: "客户要求" });
    const issues = detectD10EmptyReason(req, dict);
    expect(issues[0].evidence).toContain("客户要求");
  });

  it("空 reason → 报（长度 0 < 8）", () => {
    const req = baseReq({ reason: "" });
    const issues = detectD10EmptyReason(req, dict);
    expect(issues).toHaveLength(1);
  });
});
