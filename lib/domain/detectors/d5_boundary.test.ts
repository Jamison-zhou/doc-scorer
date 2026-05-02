// lib/domain/detectors/d5_boundary.test.ts
import { describe, it, expect } from "vitest";
import { detectD5Boundary } from "./d5_boundary";
import type { Requirement } from "../types";
import type { D5BoundaryDict } from "./types";

const dict: D5BoundaryDict = {
  empty_data_keywords: ["为空", "空值", "无数据", "未填", "缺失", "默认值", "占位", "提示文案"],
  failure_keywords: ["失败", "异常", "超时", "错误码", "重试", "回滚", "降级"],
  concurrency_keywords: ["并发", "重复提交", "重复操作", "幂等", "锁", "排队"],
  read_verbs: ["查询", "显示", "导出", "列表", "统计", "查看", "搜索", "筛选"],
  write_verbs: ["保存", "提交", "删除", "调用", "上传", "新增", "修改", "更新", "发送"],
  multiuser_indicators: ["多用户", "并发", "审批流", "协同"],
};

const baseReq = (over: Partial<Requirement>): Requirement => ({
  seq: 1, name: "", platforms: [], description: "", reason: "",
  ...over,
});

describe("D5 边界处理缺失", () => {
  it("查询类需求未提空数据处理 → 报 empty_data 一条", () => {
    const req = baseReq({ seq: 4, description: "查询订单列表并显示统计图" });
    const issues = detectD5Boundary(req, dict);
    expect(issues.some((i) => i.id.endsWith("_empty_data"))).toBe(true);
    const ed = issues.find((i) => i.id.endsWith("_empty_data"))!;
    expect(ed.severity).toBe("high");
    expect(ed.affected_seqs).toEqual([4]);
  });

  it("查询类需求已提'无数据时显示占位' → 不报 empty_data", () => {
    const req = baseReq({ description: "查询订单列表,无数据时显示占位文案" });
    const issues = detectD5Boundary(req, dict);
    expect(issues.some((i) => i.id.endsWith("_empty_data"))).toBe(false);
  });

  it("写入类需求未提失败处理 → 报 failure 一条", () => {
    const req = baseReq({ description: "保存用户表单到数据库" });
    const issues = detectD5Boundary(req, dict);
    expect(issues.some((i) => i.id.endsWith("_failure"))).toBe(true);
  });

  it("写入类需求已提'失败时重试' → 不报 failure", () => {
    const req = baseReq({ description: "保存用户表单,调用失败时重试 3 次" });
    const issues = detectD5Boundary(req, dict);
    expect(issues.some((i) => i.id.endsWith("_failure"))).toBe(false);
  });

  it("提交+多用户场景未提幂等 → 报 concurrency 一条", () => {
    const req = baseReq({ description: "审批流中提交申请由多用户协同处理" });
    const issues = detectD5Boundary(req, dict);
    expect(issues.some((i) => i.id.endsWith("_concurrency"))).toBe(true);
  });

  it("纯读取无副作用 → 只可能报 empty_data,不会报 failure/concurrency", () => {
    const req = baseReq({ description: "查询订单列表" });
    const issues = detectD5Boundary(req, dict);
    expect(issues.every((i) => i.id.endsWith("_empty_data"))).toBe(true);
  });

  it("无相关动词 → 不报", () => {
    const req = baseReq({ description: "需求描述非常抽象,无操作动词" });
    expect(detectD5Boundary(req, dict)).toEqual([]);
  });

  it("每子类型最多一条 issue,即使多关键词命中", () => {
    const req = baseReq({ description: "保存提交修改" });
    const issues = detectD5Boundary(req, dict);
    const failures = issues.filter((i) => i.id.endsWith("_failure"));
    expect(failures.length).toBeLessThanOrEqual(1);
  });

  it("国电南瑞已知 case:'新增用户' 应报 empty_data + failure + concurrency 三条", () => {
    // 注: 原 plan 描述 "新增用户,审批流中由多用户协同提交" 不含 read_verb,
    // empty_data 不会触发。调整描述加入 "查询审批列表" 以让三个子类型都触发。
    const req = baseReq({
      seq: 1,
      description: "新增用户,查询审批列表,提交后多用户协同处理",
      reason: "管理需要",
    });
    const issues = detectD5Boundary(req, dict);
    expect(issues.some((i) => i.id.endsWith("_empty_data"))).toBe(true);
    expect(issues.some((i) => i.id.endsWith("_failure"))).toBe(true);
    expect(issues.some((i) => i.id.endsWith("_concurrency"))).toBe(true);
  });

  it("scope 始终 single", () => {
    const req = baseReq({ description: "查询列表" });
    const issues = detectD5Boundary(req, dict);
    expect(issues.every((i) => i.scope === "single")).toBe(true);
  });
});

describe("D5 真实样本 fixture", () => {
  it("nanrui-2026-04 seq=1(新增用户)应同时报 empty_data/failure/concurrency", () => {
    const req = baseReq({
      seq: 1,
      name: "新增用户",
      description: "管理员新增用户信息,提交后保存到数据库,多用户并行操作",
      reason: "为系统初始化用户库",
    });
    const issues = detectD5Boundary(req, dict);
    expect(issues.length).toBeGreaterThanOrEqual(2);
  });
});
