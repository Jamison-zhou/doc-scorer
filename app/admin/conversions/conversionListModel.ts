import type { ConversionStatusMeta } from "./conversionListTypes";

export const CONVERSION_LIST_PAGE_SIZE = 20;

const STATUS_META: Record<string, ConversionStatusMeta> = {
  completed: {
    label: "✓ 已完成",
    bg: "var(--ok-soft, oklch(0.93 0.06 150))",
    fg: "var(--ok, oklch(0.45 0.12 150))",
  },
  pending: {
    label: "⏳ 进行中",
    bg: "var(--warn-soft, oklch(0.95 0.05 80))",
    fg: "var(--warn, oklch(0.5 0.12 80))",
  },
  failed: {
    label: "✕ 失败",
    bg: "var(--terra-soft)",
    fg: "var(--terra)",
  },
};

export function parseConversionPage(page: string | undefined): number {
  return Math.max(1, Number.parseInt(page ?? "1", 10) || 1);
}

export function getConversionSkip(page: number, pageSize = CONVERSION_LIST_PAGE_SIZE): number {
  return (page - 1) * pageSize;
}

export function getTotalConversionPages(total: number, pageSize = CONVERSION_LIST_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

export function getConversionPageHref(page: number): string {
  return page === 1 ? "/admin/conversions" : `/admin/conversions?page=${page}`;
}

export function getConversionElapsedSeconds(createdAt: Date, completedAt: Date | null): number | null {
  if (!completedAt) return null;
  return Math.round((completedAt.getTime() - createdAt.getTime()) / 1000);
}

export function formatConversionDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function getConversionStatusMeta(status: string): ConversionStatusMeta {
  return STATUS_META[status] ?? STATUS_META.pending;
}
