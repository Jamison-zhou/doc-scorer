import { describe, expect, it } from "vitest";
import {
  HELP_FIGURES,
  HELP_NAV_ITEMS,
  buildHelpNavHref,
  buildHelpTopNavQuota,
  formatHelpSectionNumber,
  getHelpFigure,
} from "./helpPageModel";

describe("helpPageModel", () => {
  it("keeps the help table of contents in the documented reading order", () => {
    expect(HELP_NAV_ITEMS).toEqual([
      { id: "quickstart", sectionNumber: "01", title: "快速上手", navLabel: "快速上手 (30 秒入门)" },
      { id: "report", sectionNumber: "02", title: "检测报告怎么读", navLabel: "检测报告怎么读" },
      { id: "revision", sectionNumber: "03", title: "修订与验证模式", navLabel: "修订与验证模式" },
      { id: "history", sectionNumber: "04", title: "历史与对比", navLabel: "历史与对比" },
      { id: "quota", sectionNumber: "05", title: "配额与限制", navLabel: "配额与限制" },
      { id: "faq", sectionNumber: "06", title: "常见问题", navLabel: "常见问题" },
    ]);
  });

  it("formats section numbers and nav anchors from stable ids", () => {
    expect(formatHelpSectionNumber(0)).toBe("01");
    expect(formatHelpSectionNumber(5)).toBe("06");
    expect(formatHelpSectionNumber(12)).toBe("13");
    expect(buildHelpNavHref("report")).toBe("#report");
  });

  it("centralizes screenshot metadata used by the help article", () => {
    expect(getHelpFigure("home")).toEqual({
      src: "/help-screenshots/help-02-home.png",
      alt: "业务端首页 — 上传区 + 配额 + 历史卡片",
    });
    expect(getHelpFigure("missing")).toBeUndefined();
    expect(Object.keys(HELP_FIGURES)).toEqual(["home", "reportTop", "d0Themes", "history", "me"]);
  });

  it("maps quota data into the top-nav display shape", () => {
    expect(buildHelpTopNavQuota({ used: 3, limit: 20 })).toEqual({
      used: 3,
      limit: 20,
      remaining: 17,
    });
    expect(buildHelpTopNavQuota({ used: 22, limit: 20 }).remaining).toBe(0);
    expect(buildHelpTopNavQuota({ used: 3, limit: Infinity }).remaining).toBeNull();
  });
});
