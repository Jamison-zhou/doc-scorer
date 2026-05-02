// lib/domain/detectors/d6_device.test.ts
import { describe, it, expect } from "vitest";
import { detectD6Device } from "./d6_device";
import type { Requirement } from "../types";
import type { D6DeviceDict } from "./types";

const dict: D6DeviceDict = {
  device_keywords: ["摄像头", "电子秤", "扫码枪", "PDA"],
  model_patterns: ["[A-Z]{2,}\\-?\\d{3,}", "v?\\d+\\.\\d+(\\.\\d+)?"],
};

const baseReq = (over: Partial<Requirement>): Requirement => ({
  seq: 1, name: "", platforms: [], description: "", reason: "",
  ...over,
});

describe("D6 设备型号", () => {
  it("platforms 含 device 但无型号 → 报中", () => {
    const req = baseReq({ platforms: ["device"], description: "对接设备扫码" });
    const issues = detectD6Device(req, dict);
    expect(issues).toHaveLength(1);
    expect(issues[0].severity).toBe("mid");
  });

  it("description 含设备词但无型号 → 报", () => {
    const req = baseReq({ description: "通过摄像头识别人脸" });
    const issues = detectD6Device(req, dict);
    expect(issues).toHaveLength(1);
  });

  it("有型号（HK-IPC2000）→ 不报", () => {
    const req = baseReq({ description: "通过摄像头 HK-IPC2000 识别人脸" });
    const issues = detectD6Device(req, dict);
    expect(issues).toHaveLength(0);
  });

  it("有固件版本（v1.2.3）→ 不报", () => {
    const req = baseReq({
      platforms: ["device"],
      description: "电子秤固件 v1.2.3",
    });
    const issues = detectD6Device(req, dict);
    expect(issues).toHaveLength(0);
  });

  it("不涉及设备 → 不报", () => {
    const req = baseReq({ platforms: ["web"], description: "管理员登录后台" });
    const issues = detectD6Device(req, dict);
    expect(issues).toHaveLength(0);
  });

  it("affected_seqs 含本需求", () => {
    const req = baseReq({
      seq: 11,
      platforms: ["device"],
      description: "扫码枪",
    });
    const issues = detectD6Device(req, dict);
    expect(issues[0].affected_seqs).toEqual([11]);
  });

  it("国电南瑞经典 case：视频监控但无型号", () => {
    const req = baseReq({
      seq: 11,
      platforms: ["device"],
      description: "通过摄像头实现视频监控",
      reason: "客户要求",
    });
    const issues = detectD6Device(req, dict);
    expect(issues).toHaveLength(1);
  });

  it("PDA 关键词触发但无型号 → 报", () => {
    const req = baseReq({ description: "员工通过 PDA 扫码出库" });
    const issues = detectD6Device(req, dict);
    expect(issues).toHaveLength(1);
  });
});
