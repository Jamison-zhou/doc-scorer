import { describe, expect, it } from "vitest";
import type { HolisticReviewReport, ReviewTheme } from "@/lib/domain/detectors/d0_holisticReview";
import {
  formatThemeItemCount,
  getAuditedCleanSections,
  getHolisticReviewCounts,
  getReviewItemSeverityMeta,
  getThemeAccentColor,
  getThemeMaxSeverity,
  getVisibleReviewItems,
  renderReviewHtml,
  renderReviewMarkdown,
  splitBoldSegments,
  splitRichParagraphs,
  stripMarkdownBold,
} from "./holisticReviewViewModel";

const report: HolisticReviewReport = {
  themes: [
    {
      title: "一、基础信息",
      items: [
        { title: "缺少 **项目背景**", severity: "high", anchor_issue_ids: ["i-1"] },
        { title: "措辞偏笼统", severity: "low" },
      ],
    },
    {
      title: "二、系统部署清单",
      items: [{ title: "部署方式未明确", severity: "mid" }],
    },
  ],
  closing: "整体评级 **B** 级\n\n建议补充边界条件。",
};

describe("holisticReviewViewModel", () => {
  it("counts all issues and filtered issues deterministically", () => {
    expect(getHolisticReviewCounts(report)).toEqual({
      hasFilter: false,
      totalItems: 3,
      filteredTotal: 3,
    });

    expect(getHolisticReviewCounts(report, new Set(["high", "mid"]))).toEqual({
      hasFilter: true,
      totalItems: 3,
      filteredTotal: 2,
    });
  });

  it("shows audited-clean official sections only for the official D0 format", () => {
    expect(getAuditedCleanSections(report)).toEqual([
      "三、历史修改",
      "四、总体需求描述",
      "五、详细需求",
      "六、需求确认表",
    ]);

    expect(getAuditedCleanSections({
      themes: [{ title: "自定义主题", items: [] }],
    })).toEqual([]);
  });

  it("filters visible review items and formats the item count label", () => {
    const theme = report.themes[0]!;

    expect(getVisibleReviewItems(theme)).toHaveLength(2);
    expect(getVisibleReviewItems(theme, new Set(["high"]))).toEqual([theme.items[0]]);
    expect(formatThemeItemCount(2, 2)).toBe("2 条");
    expect(formatThemeItemCount(1, 2)).toBe("1/2 条");
  });

  it("derives severity metadata for themes and rows", () => {
    const theme: ReviewTheme = {
      title: "混合主题",
      items: [
        { title: "low", severity: "low" },
        { title: "high", severity: "high" },
        { title: "mid", severity: "mid" },
      ],
    };

    expect(getThemeMaxSeverity(theme)).toBe("high");
    expect(getThemeAccentColor(theme)).toBe("var(--high)");
    expect(getReviewItemSeverityMeta({ title: "x", anchor_issue_ids: ["a-1"] })).toEqual({
      severity: "low",
      color: "var(--ink-mute)",
      background: "var(--low-soft)",
      label: "轻微",
      firstAnchor: "a-1",
    });
  });

  it("splits inline bold text and block paragraphs for rendering", () => {
    expect(splitBoldSegments("补充 **支付规则** 和 **退款规则**")).toEqual([
      { text: "补充 ", bold: false },
      { text: "支付规则", bold: true },
      { text: " 和 ", bold: false },
      { text: "退款规则", bold: true },
      { text: "", bold: false },
    ]);

    expect(splitRichParagraphs("第一段\n\n 第二段 \n\n")).toEqual(["第一段", "第二段"]);
    expect(stripMarkdownBold("补充 **项目背景**")).toBe("补充 项目背景");
  });

  it("renders clipboard markdown and safe HTML", () => {
    const rendered = renderReviewMarkdown({
      themes: [
        {
          title: "一、基础信息",
          items: [{
            title: "缺少 **项目背景**",
            severity: "high",
            evidence: "项目背景: (空)",
            consequence: "影响 <上线>",
            ask: "请明确范围",
          }],
        },
      ],
      closing: "整体评级 **B** 级",
    });

    expect(rendered).toContain("# 综合审稿报告");
    expect(rendered).toContain("### [严重] 缺少 **项目背景**");
    expect(rendered).toContain("> 项目背景: (空)");

    const html = renderReviewHtml({
      themes: [{
        title: "一、基础信息",
        items: [{ title: "缺少 **项目背景**", consequence: "影响 <上线>" }],
      }],
    });

    expect(html).toContain("<b>项目背景</b>");
    expect(html).toContain("影响 &lt;上线&gt;");
  });
});
