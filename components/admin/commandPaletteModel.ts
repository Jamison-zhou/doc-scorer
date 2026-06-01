import type { SearchResult } from "@/app/api/admin/search/route";

export const COMMAND_PALETTE_TYPE_LABEL: Record<SearchResult["type"], string> = {
  user: "用户",
  case: "案例",
  file: "文件",
  run: "运行记录",
};

export const COMMAND_PALETTE_TYPE_ICON: Record<SearchResult["type"], string> = {
  user: "👤",
  case: "📋",
  file: "📄",
  run: "⚙️",
};

const COMMAND_PALETTE_TYPE_ORDER: SearchResult["type"][] = ["user", "case", "file", "run"];

export interface CommandPaletteShortcutInput {
  platform: string;
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
}

export function buildCommandPaletteSearchUrl(query: string, limit = 20): string | null {
  const trimmed = query.trim();
  if (!trimmed) return null;
  return `/api/admin/search?q=${encodeURIComponent(trimmed)}&limit=${limit}`;
}

export function isCommandPaletteTrigger(input: CommandPaletteShortcutInput): boolean {
  const isMac = input.platform.toUpperCase().includes("MAC");
  const key = input.key.toLowerCase();
  return key === "k" && (isMac ? input.metaKey : input.ctrlKey);
}

export function getCommandPaletteGroups(results: SearchResult[]) {
  return COMMAND_PALETTE_TYPE_ORDER
    .map((type) => ({
      type,
      label: COMMAND_PALETTE_TYPE_LABEL[type],
      icon: COMMAND_PALETTE_TYPE_ICON[type],
      items: results.filter((result) => result.type === type),
    }))
    .filter((group) => group.items.length > 0);
}

export function getNextCommandPaletteIndex(
  currentIndex: number,
  direction: "up" | "down",
  resultCount: number,
): number {
  if (resultCount <= 0) return 0;
  if (direction === "down") return Math.min(currentIndex + 1, resultCount - 1);
  return Math.max(currentIndex - 1, 0);
}

export function getCommandPaletteActiveTarget(
  results: SearchResult[],
  activeIndex: number,
): SearchResult | null {
  return results[activeIndex] ?? null;
}
