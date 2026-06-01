import { describe, expect, it } from "vitest";
import {
  REVIEW_OUTCOME_OPTIONS,
  buildReviewModePatch,
  getReviewModeIssueChips,
  getReviewModeKeyAction,
} from "./reviewModeModel";

describe("reviewModeModel", () => {
  it("keeps outcome option order, shortcuts, and labels stable", () => {
    expect(REVIEW_OUTCOME_OPTIONS).toEqual([
      { value: "standard", label: "已用标准模块", shortcut: "1" },
      { value: "custom", label: "大量定制", shortcut: "2" },
      { value: "failed", label: "失败 / 被否", shortcut: "3" },
    ]);
  });

  it("maps requirement run counts into review chips with zero fallbacks", () => {
    expect(getReviewModeIssueChips({
      high_count: 3,
      mid_count: null,
      low_count: 1,
      total_issues: null,
    })).toEqual([
      { label: "高", n: 3, color: "var(--high)" },
      { label: "中", n: 0, color: "var(--warn)" },
      { label: "低", n: 1, color: "var(--ink-3)" },
      { label: "共", n: 0, color: "var(--ink-2)" },
    ]);
  });

  it("builds the PATCH body while trimming optional notes", () => {
    expect(buildReviewModePatch("standard", "  可以复用模块  ", "module-1")).toEqual({
      outcome: "standard",
      outcome_note: "可以复用模块",
      standard_module_id: "module-1",
    });
    expect(buildReviewModePatch("failed", "   ", null)).toEqual({
      outcome: "failed",
      outcome_note: undefined,
      standard_module_id: null,
    });
  });

  it("maps keyboard input to review actions without firing inside form controls", () => {
    expect(getReviewModeKeyAction("Enter", "DIV")).toEqual({ type: "save", preventDefault: true });
    expect(getReviewModeKeyAction(" ", "DIV")).toEqual({ type: "skip", preventDefault: true });
    expect(getReviewModeKeyAction("ArrowRight", "DIV")).toEqual({ type: "skip", preventDefault: true });
    expect(getReviewModeKeyAction("ArrowLeft", "DIV")).toEqual({ type: "previous", preventDefault: true });
    expect(getReviewModeKeyAction("1", "DIV")).toEqual({ type: "outcome", outcome: "standard" });
    expect(getReviewModeKeyAction("2", "DIV")).toEqual({ type: "outcome", outcome: "custom" });
    expect(getReviewModeKeyAction("3", "DIV")).toEqual({ type: "outcome", outcome: "failed" });
    expect(getReviewModeKeyAction("Escape", "TEXTAREA")).toEqual({ type: "close" });
    expect(getReviewModeKeyAction("Enter", "TEXTAREA")).toBeNull();
    expect(getReviewModeKeyAction("1", "BUTTON")).toBeNull();
  });
});
