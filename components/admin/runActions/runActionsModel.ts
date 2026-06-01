import type { PreviewMode } from "./runActionsTypes";

export function shouldShowConvert({
  isCompleted,
  canConvert,
  totalIssues,
}: {
  isCompleted?: boolean;
  canConvert?: boolean;
  totalIssues?: number | null;
}): boolean {
  return isCompleted !== false && Boolean(canConvert) && (totalIssues ?? -1) === 0;
}

export function readFilenameFromContentDisposition(header: string | null, fallback: string): string {
  const disposition = header ?? "";
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match) return decodeURIComponent(utf8Match[1]);

  const plainMatch = disposition.match(/filename="?([^";]+)"?/i);
  return plainMatch ? plainMatch[1] : fallback;
}

export function getPreviewFilename(mode: PreviewMode): string {
  return mode.kind === "pdf" || mode.kind === "docx" ? mode.filename : "查看原文";
}

export function getPreviewStatusText(mode: PreviewMode): string {
  if (mode.kind === "loading") return "正在加载 (Word 转 PDF 约 2-4 秒)…";
  if (mode.kind === "pdf") return "Word 视觉 · 99% 还原 (PDF)";
  if (mode.kind === "docx") return "网页渲染 · 95% 还原 (Word 转换不可用,自动降级)";
  return "加载失败";
}

export function getDeltaMetricMeta(delta: number, highSev = false): { sign: string; color: string } {
  const sign = delta > 0 ? "+" : "";
  const color = delta > 0
    ? (highSev ? "var(--high)" : "var(--warn)")
    : delta < 0
      ? "var(--ok)"
      : "var(--ink-3)";
  return { sign, color };
}
