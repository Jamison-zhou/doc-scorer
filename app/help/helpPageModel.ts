import { quotaRemainingValue } from "@/lib/platform/quotaDisplay";

export interface HelpNavItem {
  id: string;
  sectionNumber: string;
  title: string;
  navLabel: string;
}

export interface HelpFigure {
  src: string;
  alt: string;
}

export interface HelpQuotaInput {
  used: number;
  limit: number;
}

export const HELP_SECTIONS = {
  quickstart: { id: "quickstart", sectionNumber: "01", title: "快速上手", navLabel: "快速上手 (30 秒入门)" },
  report: { id: "report", sectionNumber: "02", title: "检测报告怎么读", navLabel: "检测报告怎么读" },
  revision: { id: "revision", sectionNumber: "03", title: "修订与验证模式", navLabel: "修订与验证模式" },
  history: { id: "history", sectionNumber: "04", title: "历史与对比", navLabel: "历史与对比" },
  quota: { id: "quota", sectionNumber: "05", title: "配额与限制", navLabel: "配额与限制" },
  faq: { id: "faq", sectionNumber: "06", title: "常见问题", navLabel: "常见问题" },
} as const satisfies Record<string, HelpNavItem>;

export const HELP_NAV_ITEMS: readonly HelpNavItem[] = Object.values(HELP_SECTIONS);

export const HELP_FIGURES = {
  home: {
    src: "/help-screenshots/help-02-home.png",
    alt: "业务端首页 — 上传区 + 配额 + 历史卡片",
  },
  reportTop: {
    src: "/help-screenshots/help-03-report-top.png",
    alt: "报告页顶部 — 评分 75/B 级 + 严重度分布",
  },
  d0Themes: {
    src: "/help-screenshots/help-04-d0-themes.png",
    alt: "综合审稿报告区 — D0 主题分组展开后, 看到具体问题与改写建议",
  },
  history: {
    src: "/help-screenshots/help-05-history.png",
    alt: "历史页 — 含最新一份卡片 + 列表 + 状态统计",
  },
  me: {
    src: "/help-screenshots/help-06-me.png",
    alt: "账号设置页 — 头像、密码、今日配额与用量统计",
  },
} as const satisfies Record<string, HelpFigure>;

export function formatHelpSectionNumber(index: number): string {
  return String(index + 1).padStart(2, "0");
}

export function buildHelpNavHref(id: string): string {
  return `#${id}`;
}

export function getHelpFigure(id: string): HelpFigure | undefined {
  return HELP_FIGURES[id as keyof typeof HELP_FIGURES];
}

export function buildHelpTopNavQuota(quota: HelpQuotaInput): HelpQuotaInput & { remaining: number | null } {
  return {
    used: quota.used,
    limit: quota.limit,
    remaining: quotaRemainingValue(quota.used, quota.limit),
  };
}
