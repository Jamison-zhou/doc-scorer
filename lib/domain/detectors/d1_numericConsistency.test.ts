// lib/domain/detectors/d1_numericConsistency.test.ts
import { describe, it, expect } from "vitest";
import { detectD1NumericConsistency } from "./d1_numericConsistency";
import type { Requirement } from "../types";

const baseReq = (over: Partial<Requirement>): Requirement => ({
  seq: 1,
  name: "",
  platforms: ["web"],
  description: "",
  reason: "",
  ...over,
});

describe("D1 数值/量纲一致性", () => {
  it("name 200 人 vs description 200 条 → 报高", () => {
    const req = baseReq({
      name: "支持 200 人同时在线",
      description: "系统支持 200 条订单并行处理",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues).toHaveLength(1);
    expect(issues[0].severity).toBe("high");
    expect(issues[0].detector).toBe("D1_numeric_consistency");
    expect(issues[0].evidence).toContain("200");
  });

  it("name 与 description 同量纲（200 人 vs 200 名用户）→ 不报", () => {
    const req = baseReq({
      name: "支持 200 人在线",
      description: "200 名用户可登录",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues).toHaveLength(0);
  });

  it("name 30 天 vs description 1 个月 → 报高（同量纲不同数字）", () => {
    const req = baseReq({
      name: "保留 30 天数据",
      description: "存储 1 个月数据",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues.length).toBeGreaterThanOrEqual(1);
  });

  it("reason 的数字与 name 不一致 → 报高", () => {
    const req = baseReq({
      name: "支持 200 人在线",
      description: "支持 200 人",
      reason: "为支持千人并发场景",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues.length).toBeGreaterThanOrEqual(1);
  });

  it("中文数字归一化（两百人 → 200 人）", () => {
    const req = baseReq({
      name: "支持两百人在线",
      description: "200 条订单处理",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues).toHaveLength(1);
  });

  it("全角数字归一化（２００人 → 200 人）", () => {
    const req = baseReq({
      name: "支持２００人",
      description: "200 条订单",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues).toHaveLength(1);
  });

  it("无任何数字 → 不报", () => {
    const req = baseReq({
      name: "用户登录",
      description: "管理员可登录后台",
      reason: "权限管控",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues).toHaveLength(0);
  });

  it("仅一个字段有数字 → 不报（D3 处理）", () => {
    const req = baseReq({
      name: "支持 200 人",
      description: "用户可登录",
      reason: "权限管控",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues).toHaveLength(0);
  });

  it("国电南瑞经典 case：200 个人 vs 200 条", () => {
    const req = baseReq({
      seq: 4,
      name: "支持 200 个人同时在线",
      description: "挂单数量增加到 200 条",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues).toHaveLength(1);
    expect(issues[0].affected_seqs).toEqual([4]);
  });

  it("Phase G ideal-template:同字段内不同时间窗口(15秒重试 / 30秒禁用) → 不报", () => {
    // 这两个秒数描述的是不同业务概念(重试窗口 vs 禁用倒计时)，
    // 同字段内同单位不同时间值不应触发"时间不一致"误报。
    const req = baseReq({
      seq: 1,
      description: "允许用户在15秒内最多自动重试3次，超出后禁用按钮30秒",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues).toHaveLength(0);
  });

  it("Phase G:跨字段时间不一致仍要报(name 30 秒 vs description 60 秒)", () => {
    const req = baseReq({
      name: "操作超时 30 秒",
      description: "若超过 60 秒仍未响应则取消",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues.length).toBeGreaterThanOrEqual(1);
  });

  it("Phase G:同字段内不同单位时间(30 天 vs 1 月) → 仍报(精度差异)", () => {
    const req = baseReq({
      description: "数据保留 30 天，归档周期 1 月",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues.length).toBeGreaterThanOrEqual(1);
  });

  it("Phase G:同字段内同单位不同数值(非时间组,4个 vs 5个字段) → 仍报", () => {
    // 非时间组(量),同字段同单位不同数值(4 vs 5)是 catering-CLIENT_B seq=4 的真缺陷
    const req = baseReq({
      seq: 4,
      name: "增加四个字段",
      description: "展示 4个 字段，列表显示 5个 字段",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues.length).toBeGreaterThanOrEqual(1);
  });
});
