import type {
  HolisticReviewReport,
  ReviewItem,
  ReviewTheme,
} from "@/lib/domain/detectors/d0_holisticReview";

export type ReviewSeverity = "high" | "mid" | "low";

/**
 * New D0 prompt fixed section titles. Missing official sections are shown as
 * audited-clean only when at least one official section is present.
 */
export const OFFICIAL_THEME_TITLES = [
  "一、基础信息",
  "二、系统部署清单",
  "三、历史修改",
  "四、总体需求描述",
  "五、详细需求",
  "六、需求确认表",
] as const;

export const SEVERITY_COLOR: Record<ReviewSeverity, string> = {
  high: "var(--high)",
  mid: "oklch(0.55 0.14 80)",
  low: "var(--ink-mute)",
};

export const SEVERITY_BACKGROUND: Record<ReviewSeverity, string> = {
  high: "var(--high-soft)",
  mid: "var(--mid-soft)",
  low: "var(--low-soft)",
};

export const SEVERITY_LABEL: Record<ReviewSeverity, string> = {
  high: "严重",
  mid: "中等",
  low: "轻微",
};

const SEVERITY_ORDER: Record<ReviewSeverity, number> = { high: 3, mid: 2, low: 1 };

function hasSeverityFilter(severityFilter?: Set<ReviewSeverity>): boolean {
  return !!severityFilter && severityFilter.size > 0;
}

export function getHolisticReviewCounts(
  report: HolisticReviewReport,
  severityFilter?: Set<ReviewSeverity>,
): { hasFilter: boolean; totalItems: number; filteredTotal: number } {
  const hasFilter = hasSeverityFilter(severityFilter);
  const totalItems = report.themes.reduce((count, theme) => count + theme.items.length, 0);
  const filteredTotal = hasFilter
    ? report.themes.reduce(
        (count, theme) => count + getVisibleReviewItems(theme, severityFilter).length,
        0,
      )
    : totalItems;

  return { hasFilter, totalItems, filteredTotal };
}

export function getAuditedCleanSections(report: HolisticReviewReport): string[] {
  const presentTitles = new Set(report.themes.map((theme) => theme.title));
  const isOfficialFormat = report.themes.some((theme) =>
    (OFFICIAL_THEME_TITLES as readonly string[]).includes(theme.title),
  );

  return isOfficialFormat
    ? OFFICIAL_THEME_TITLES.filter((title) => !presentTitles.has(title))
    : [];
}

export function getVisibleReviewItems(
  theme: ReviewTheme,
  severityFilter?: Set<ReviewSeverity>,
): ReviewTheme["items"] {
  if (!hasSeverityFilter(severityFilter)) return theme.items;
  return theme.items.filter((item) => !!item.severity && severityFilter!.has(item.severity));
}

export function getThemeMaxSeverity(theme: ReviewTheme): ReviewSeverity {
  return theme.items.reduce<ReviewSeverity>((max, item) => {
    const severity = item.severity ?? "low";
    return SEVERITY_ORDER[severity] > SEVERITY_ORDER[max] ? severity : max;
  }, "low");
}

export function getThemeAccentColor(theme: ReviewTheme): string {
  return SEVERITY_COLOR[getThemeMaxSeverity(theme)];
}

export function formatThemeItemCount(visibleCount: number, totalCount: number): string {
  return visibleCount === totalCount ? `${totalCount} 条` : `${visibleCount}/${totalCount} 条`;
}

export function getReviewItemSeverityMeta(item: ReviewItem): {
  severity: ReviewSeverity;
  color: string;
  background: string;
  label: string;
  firstAnchor: string | undefined;
} {
  const severity = item.severity ?? "low";
  return {
    severity,
    color: SEVERITY_COLOR[severity],
    background: SEVERITY_BACKGROUND[severity],
    label: SEVERITY_LABEL[severity],
    firstAnchor: item.anchor_issue_ids?.[0],
  };
}

export function splitBoldSegments(text: string): Array<{ text: string; bold: boolean }> {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return { text: part.slice(2, -2), bold: true };
    }
    return { text: part, bold: false };
  });
}

export function splitRichParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

export function stripMarkdownBold(text: string): string {
  return text.replace(/\*\*([^*]+)\*\*/g, "$1");
}

export function renderReviewMarkdown(report: HolisticReviewReport): string {
  const lines: string[] = [];
  lines.push("# 综合审稿报告");
  lines.push("");
  for (const theme of report.themes) {
    lines.push(`## ${theme.title}`);
    lines.push("");
    for (const item of theme.items) {
      const severity = item.severity ? `[${SEVERITY_LABEL[item.severity] ?? item.severity}] ` : "";
      lines.push(`### ${severity}${item.title}`);
      if (item.evidence) lines.push(`> ${item.evidence}`);
      if (item.consequence) lines.push(`- **后果:** ${item.consequence}`);
      if (item.ask) lines.push(`- **需要明确:** ${item.ask}`);
      lines.push("");
    }
  }
  if (report.closing) {
    lines.push("## 总评");
    lines.push("");
    lines.push(report.closing);
  }
  return lines.join("\n");
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderInlineMarkdownHtml(text: string): string {
  return splitBoldSegments(text)
    .map((segment) => (segment.bold ? `<b>${escapeHtml(segment.text)}</b>` : escapeHtml(segment.text)))
    .join("");
}

export function renderReviewHtml(report: HolisticReviewReport): string {
  const parts: string[] = [];
  parts.push("<h1>综合审稿报告</h1>");
  for (const theme of report.themes) {
    parts.push(`<h2>${escapeHtml(theme.title)}</h2>`);
    for (const item of theme.items) {
      const severity = item.severity ? `[${SEVERITY_LABEL[item.severity] ?? item.severity}] ` : "";
      parts.push(`<h3>${escapeHtml(severity)}${renderInlineMarkdownHtml(item.title)}</h3>`);
      if (item.evidence) parts.push(`<blockquote>${escapeHtml(item.evidence)}</blockquote>`);
      if (item.consequence) {
        parts.push(`<p><b>后果:</b> ${renderInlineMarkdownHtml(item.consequence)}</p>`);
      }
      if (item.ask) {
        parts.push(`<p><b>需要明确:</b> ${renderInlineMarkdownHtml(item.ask)}</p>`);
      }
    }
  }
  if (report.closing) {
    parts.push("<h2>总评</h2>");
    parts.push(`<p>${renderInlineMarkdownHtml(report.closing)}</p>`);
  }
  return parts.join("\n");
}
