import { describe, expect, it } from "vitest";
import type { RequirementsBreakdown } from "@/lib/domain/requirementsBreakdown";
import {
  buildBreakdownGenerateRequest,
  extractBreakdownGenerateResult,
  formatBreakdownGeneratedAt,
  renderBreakdownHtml,
  renderBreakdownMarkdown,
} from "./breakdownViewModel";

const sampleBreakdown: RequirementsBreakdown = {
  project_name: "测试项目",
  baseline_version: "V5.39.7",
  breakdown: [
    {
      id: "B1",
      title: "核销 <测试> & 订单",
      version: "V5.39.7",
      background: "门店需要核销订单。",
      overview: "提供订单核销能力。",
      scenarios: "店员扫码后确认核销。",
      function_points: ["扫码识别订单", "写入核销记录"],
      optimization: {
        suggestions: "复用现有订单状态机。",
        feasibility: "技术可行, 工期低。",
      },
      exception_scenarios: "重复扫码时阻止二次核销。",
      dev_assignments: [
        { module: "服务端", task: "增加核销接口", role_hint: "后端" },
      ],
    },
  ],
};

describe("breakdownViewModel", () => {
  it("builds generation requests from explicit request or legacy case id", () => {
    expect(buildBreakdownGenerateRequest({
      generateRequest: { url: "/api/admin/conversions", body: { runId: "run-1" } },
      caseId: "case-1",
    })).toEqual({
      url: "/api/admin/conversions",
      init: {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{\"runId\":\"run-1\"}",
      },
    });

    expect(buildBreakdownGenerateRequest({ caseId: "case-1" })).toEqual({
      url: "/api/admin/cases/case-1/generate-breakdown",
      init: { method: "POST" },
    });

    expect(() => buildBreakdownGenerateRequest({})).toThrow("BreakdownView 缺少 generateRequest 或 caseId");
  });

  it("extracts generated breakdowns and preserves existing error priority", () => {
    expect(extractBreakdownGenerateResult({ output: sampleBreakdown }, true, 200)).toBe(sampleBreakdown);
    expect(extractBreakdownGenerateResult({ breakdown: sampleBreakdown }, true, 200)).toBe(sampleBreakdown);
    expect(() => extractBreakdownGenerateResult({ message: "模型超时", error: "fallback" }, false, 504))
      .toThrow("模型超时");
    expect(() => extractBreakdownGenerateResult({}, false, 500)).toThrow("HTTP 500");
  });

  it("formats generated timestamps exactly as the header displays them", () => {
    expect(formatBreakdownGeneratedAt("2026-05-31T13:45:20.000Z")).toBe("2026-05-31 13:45");
    expect(formatBreakdownGeneratedAt(null)).toBeNull();
  });

  it("renders markdown for rich clipboard plain text", () => {
    expect(renderBreakdownMarkdown(sampleBreakdown)).toContain("# 测试项目 需求清单");
    expect(renderBreakdownMarkdown(sampleBreakdown)).toContain("## B1: 核销 <测试> & 订单");
    expect(renderBreakdownMarkdown(sampleBreakdown)).toContain("  - 扫码识别订单");
    expect(renderBreakdownMarkdown(sampleBreakdown)).toContain("- 服务端:增加核销接口 - 后端");
  });

  it("renders escaped html for rich clipboard paste", () => {
    const html = renderBreakdownHtml(sampleBreakdown);
    expect(html).toContain("<h1>测试项目 需求清单</h1>");
    expect(html).toContain("<h2>B1: 核销 &lt;测试&gt; &amp; 订单</h2>");
    expect(html).toContain("<li>扫码识别订单</li>");
    expect(html).toContain("<li><b>服务端:</b> 增加核销接口 <code>后端</code></li>");
  });
});
