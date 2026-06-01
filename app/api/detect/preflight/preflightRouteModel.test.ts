import { describe, expect, it } from "vitest";
import {
  buildNoComparableTextPreflightResponse,
  buildPreflightError,
  buildPreflightSuccess,
  getPreflightFormBlocker,
  getPreflightRecommendation,
  getPreviousRunBlocker,
} from "./preflightRouteModel";

describe("detect preflight route model", () => {
  it("builds error and success bodies", () => {
    expect(buildPreflightError("UNAUTHORIZED")).toEqual({ ok: false, error: "UNAUTHORIZED" });
    expect(buildPreflightError("PARSE_FAILED", "文件解析失败")).toEqual({
      ok: false,
      error: "PARSE_FAILED",
      message: "文件解析失败",
    });

    const changeMagnitude = { sizeDelta: 0.1, sectionDelta: 0.2, isLarge: false, reason: "small" };
    expect(buildPreflightSuccess(changeMagnitude, "verification")).toEqual({
      ok: true,
      changeMagnitude,
      recommended: "verification",
    });
  });

  it("validates multipart fields", () => {
    expect(getPreflightFormBlocker(null, "run-1")).toEqual({ status: 400, body: buildPreflightError("MISSING_FILE") });
    expect(getPreflightFormBlocker("not-file", "run-1")).toEqual({
      status: 400,
      body: buildPreflightError("MISSING_FILE"),
    });
    expect(getPreflightFormBlocker(new File(["x"], "req.docx"), null)).toEqual({
      status: 400,
      body: buildPreflightError("MISSING_PREV_RUN_ID"),
    });
    expect(getPreflightFormBlocker(new File(["x"], "req.docx"), "")).toEqual({
      status: 400,
      body: buildPreflightError("MISSING_PREV_RUN_ID"),
    });
    expect(getPreflightFormBlocker(new File(["x"], "req.docx"), "run-1")).toBeNull();
  });

  it("blocks missing, foreign, or incomplete previous runs", () => {
    expect(getPreviousRunBlocker(null, "user-1")).toEqual({
      status: 400,
      body: buildPreflightError("PREV_RUN_NOT_FOUND_OR_NOT_COMPLETED"),
    });
    expect(getPreviousRunBlocker({ user_id: "other", status: "completed" }, "user-1")).toEqual({
      status: 400,
      body: buildPreflightError("PREV_RUN_NOT_FOUND_OR_NOT_COMPLETED"),
    });
    expect(getPreviousRunBlocker({ user_id: "user-1", status: "running" }, "user-1")).toEqual({
      status: 400,
      body: buildPreflightError("PREV_RUN_NOT_FOUND_OR_NOT_COMPLETED"),
    });
    expect(getPreviousRunBlocker({ user_id: "user-1", status: "completed" }, "user-1")).toBeNull();
  });

  it("builds no-comparable-text fallback response", () => {
    expect(buildNoComparableTextPreflightResponse()).toEqual({
      ok: true,
      changeMagnitude: {
        sizeDelta: 0,
        sectionDelta: 0,
        isLarge: true,
        reason: "上版无可比对文本（原文档可能解析失败或检测未完成）",
      },
      recommended: "baseline",
    });
  });

  it("recommends baseline for large changes and verification otherwise", () => {
    expect(getPreflightRecommendation({ sizeDelta: 0.4, sectionDelta: 0, isLarge: true, reason: "large" })).toBe(
      "baseline",
    );
    expect(getPreflightRecommendation({ sizeDelta: 0.1, sectionDelta: 0, isLarge: false, reason: "small" })).toBe(
      "verification",
    );
  });
});
