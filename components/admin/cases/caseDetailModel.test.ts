import { describe, expect, it } from "vitest";
import type { Outcome } from "./caseDetailTypes";
import { isReviewDirty, OUTCOME_COLOR, OUTCOME_LABEL, OUTCOMES, relativeTime } from "./caseDetailModel";

describe("caseDetailModel", () => {
  it("formats relative time with an injected current time", () => {
    const now = new Date("2026-05-30T12:00:00").getTime();

    expect(relativeTime("2026-05-30T11:59:40", now)).toBe("刚刚");
    expect(relativeTime("2026-05-30T11:42:00", now)).toBe("18 分钟前");
    expect(relativeTime("2026-05-30T08:00:00", now)).toBe("4 小时前");
    expect(relativeTime("2026-05-25T12:00:00", now)).toBe("5 天前");
    expect(relativeTime("2026-04-15T12:00:00", now)).toBe("1 个月前");
  });

  it("detects review dirty state from outcome, note, and module changes", () => {
    const data = {
      outcome: "draft" as Outcome,
      outcome_note: "old note",
      standard_module: { id: "module-1", name: "模块", version: "1.0" },
    };

    expect(isReviewDirty(data, { outcome: "draft", note: "old note", moduleId: "module-1" })).toBe(false);
    expect(isReviewDirty(data, { outcome: "standard", note: "old note", moduleId: "module-1" })).toBe(true);
    expect(isReviewDirty(data, { outcome: "draft", note: "new note", moduleId: "module-1" })).toBe(true);
    expect(isReviewDirty(data, { outcome: "draft", note: "old note", moduleId: "module-2" })).toBe(true);
  });

  it("defines labels and colors for every allowed outcome", () => {
    expect(OUTCOMES).toEqual(["draft", "standard", "custom", "failed"]);
    for (const outcome of OUTCOMES) {
      expect(OUTCOME_LABEL[outcome]).toBeTruthy();
      expect(OUTCOME_COLOR[outcome]).toMatch(/^var\(--/);
    }
  });
});
