// lib/domain/detectors/d7_platform.test.ts
import { describe, it, expect } from "vitest";
import { detectD7Platform } from "./d7_platform";
import type { Requirement } from "../types";
import type { D7PlatformDict } from "./types";

const dict: D7PlatformDict = {
  keyword_to_platform: [
    { keyword: "后台", expected_platform: "web" },
    { keyword: "管理后台", expected_platform: "web" },
    { keyword: "PC 端", expected_platform: "web" },
    { keyword: "网页", expected_platform: "web" },
    { keyword: "App", expected_platform: "mobile" },
    { keyword: "手机", expected_platform: "mobile" },
    { keyword: "小程序", expected_platform: "mobile" },
    { keyword: "H5", expected_platform: "mobile" },
    { keyword: "管理端 App", expected_platform: "admin-app" },
    { keyword: "店长端", expected_platform: "admin-app" },
    { keyword: "扫码", expected_platform: "mobile" },
    { keyword: "网页点餐", expected_platform: "web-ordering" },
    { keyword: "设备", expected_platform: "device" },
    { keyword: "硬件", expected_platform: "device" },
  ],
};

const baseReq = (over: Partial<Requirement>): Requirement => ({
  seq: 1, name: "", platforms: [], description: "", reason: "",
  ...over,
});

describe("D7 端一致性", () => {
  it("description 含'后台'但 platforms 不含 web → 报", () => {
    const req = baseReq({ seq: 3, description: "在后台进行用户管理", platforms: ["mobile"] });
    const issues = detectD7Platform(req, dict);
    expect(issues.length).toBe(1);
    expect(issues[0].detector).toBe("D7_platform_consistency");
    expect(issues[0].severity).toBe("mid");
    expect(issues[0].scope).toBe("single");
    expect(issues[0].affected_seqs).toEqual([3]);
    // 改写后:message 用中文标签,但 issue.id 仍含原始 platform 字符串
    expect(issues[0].message).toContain("网页端");
    expect(issues[0].id).toContain("_web");
  });

  it("description 含'小程序'但 platforms 不含 mobile → 报", () => {
    const req = baseReq({ description: "小程序扫码下单", platforms: ["web"] });
    const issues = detectD7Platform(req, dict);
    // "小程序" 与 "扫码" 都期望 mobile → 期望 mobile 一次（去重）
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain("移动端");
    expect(issues[0].id).toContain("_mobile");
  });

  it("description 含'后台'且 platforms 含 web → 不报", () => {
    const req = baseReq({ description: "在后台进行用户管理", platforms: ["web"] });
    expect(detectD7Platform(req, dict)).toEqual([]);
  });

  it("description 多端关键词都覆盖 → 不报", () => {
    const req = baseReq({
      description: "后台和小程序双端协同",
      platforms: ["web", "mobile"],
    });
    expect(detectD7Platform(req, dict)).toEqual([]);
  });

  it("description 含'管理端 App'但 platforms 不含 admin-app → 报 admin-app", () => {
    const req = baseReq({ description: "管理端 App 推送通知", platforms: ["mobile"] });
    const issues = detectD7Platform(req, dict);
    expect(issues.some((i) => i.id.endsWith("_admin-app"))).toBe(true);
    expect(issues.some((i) => i.message.includes("管理端 App"))).toBe(true);
  });

  it("多个缺失端 → 每端一条 issue", () => {
    const req = baseReq({
      description: "后台导出报表，App 接收推送",
      platforms: [],
    });
    const issues = detectD7Platform(req, dict);
    // 改写后 message 是中文,改用 issue.id 后缀判定 platform
    const platforms = new Set(issues.map((i) => i.id.split("_").pop()));
    expect(platforms.has("web")).toBe(true);
    expect(platforms.has("mobile")).toBe(true);
  });

  it("name 字段也参与扫描", () => {
    const req = baseReq({ name: "后台用户管理", description: "支持权限分配", platforms: ["mobile"] });
    const issues = detectD7Platform(req, dict);
    expect(issues.length).toBe(1);
  });

  it("reason 字段也参与扫描", () => {
    const req = baseReq({ description: "支持权限分配", reason: "便于后台管理", platforms: ["mobile"] });
    const issues = detectD7Platform(req, dict);
    expect(issues.length).toBe(1);
  });

  it("issue id 稳定:detector + seq + expected_platform", () => {
    const req = baseReq({ seq: 7, description: "在后台维护", platforms: [] });
    const issues = detectD7Platform(req, dict);
    expect(issues[0].id).toBe("D7_platform_consistency_7_web");
  });
});
