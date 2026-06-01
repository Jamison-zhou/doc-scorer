import { describe, expect, it } from "vitest";
import {
  buildCommandPaletteSearchUrl,
  getCommandPaletteActiveTarget,
  getCommandPaletteGroups,
  getNextCommandPaletteIndex,
  isCommandPaletteTrigger,
} from "./commandPaletteModel";

const result = (id: string, type: "user" | "case" | "file" | "run") => ({
  id,
  type,
  title: `${type}-${id}`,
  subtitle: "",
  href: `/${type}/${id}`,
});

describe("commandPaletteModel", () => {
  it("builds search URLs only for non-empty queries", () => {
    expect(buildCommandPaletteSearchUrl("  ")).toBeNull();
    expect(buildCommandPaletteSearchUrl(" 张 三 ")).toBe("/api/admin/search?q=%E5%BC%A0%20%E4%B8%89&limit=20");
    expect(buildCommandPaletteSearchUrl("case", 5)).toBe("/api/admin/search?q=case&limit=5");
  });

  it("detects platform-specific command palette shortcuts", () => {
    expect(isCommandPaletteTrigger({ platform: "MacIntel", key: "k", metaKey: true, ctrlKey: false })).toBe(true);
    expect(isCommandPaletteTrigger({ platform: "Win32", key: "k", metaKey: false, ctrlKey: true })).toBe(true);
    expect(isCommandPaletteTrigger({ platform: "Win32", key: "k", metaKey: true, ctrlKey: false })).toBe(false);
    expect(isCommandPaletteTrigger({ platform: "MacIntel", key: "p", metaKey: true, ctrlKey: false })).toBe(false);
  });

  it("groups results in the stable display order with labels and icons", () => {
    expect(getCommandPaletteGroups([
      result("r1", "run"),
      result("u1", "user"),
      result("f1", "file"),
      result("c1", "case"),
    ])).toEqual([
      { type: "user", label: "用户", icon: "👤", items: [result("u1", "user")] },
      { type: "case", label: "案例", icon: "📋", items: [result("c1", "case")] },
      { type: "file", label: "文件", icon: "📄", items: [result("f1", "file")] },
      { type: "run", label: "运行记录", icon: "⚙️", items: [result("r1", "run")] },
    ]);
  });

  it("keeps active index navigation inside result bounds", () => {
    expect(getNextCommandPaletteIndex(0, "down", 3)).toBe(1);
    expect(getNextCommandPaletteIndex(2, "down", 3)).toBe(2);
    expect(getNextCommandPaletteIndex(1, "up", 3)).toBe(0);
    expect(getNextCommandPaletteIndex(0, "up", 3)).toBe(0);
    expect(getNextCommandPaletteIndex(4, "down", 0)).toBe(0);
  });

  it("returns the active target only when the index points at a result", () => {
    const results = [result("u1", "user"), result("c1", "case")];

    expect(getCommandPaletteActiveTarget(results, 1)).toEqual(result("c1", "case"));
    expect(getCommandPaletteActiveTarget(results, -1)).toBeNull();
    expect(getCommandPaletteActiveTarget(results, 2)).toBeNull();
  });
});
