import { describe, expect, it } from "vitest";
import {
  buildDefaultSnapshotName,
  buildSnapshotCreatePayload,
  buildSnapshotDeleteMessage,
  formatSnapshotCreatedAt,
  getSnapshotDotLabel,
  getSnapshotErrorMessage,
  getSnapshotKindLabel,
  getSnapshotVersionSummary,
} from "./snapshotsPanelModel";

describe("snapshotsPanelModel", () => {
  it("formats snapshot metadata", () => {
    expect(formatSnapshotCreatedAt("2026-05-31T01:02:03.000Z")).toBe("2026-05-31 01:02");
    expect(getSnapshotKindLabel({ is_auto: true })).toBe("自动");
    expect(getSnapshotKindLabel({ is_auto: false })).toBe("手动");
    expect(getSnapshotDotLabel({ is_auto: true })).toBe("A");
    expect(getSnapshotDotLabel({ is_auto: false })).toBe("M");
  });

  it("formats detector versions with an 80-character cap", () => {
    expect(getSnapshotVersionSummary({ d1_terms: "v1", d2_rules: "v2" })).toBe("d1=v1  ·  d2=v2");
    expect(getSnapshotVersionSummary({ long_detector_name: "1234567890".repeat(10) })).toHaveLength(80);
  });

  it("builds delete messages and default names", () => {
    expect(buildSnapshotDeleteMessage({ name: "基线" })).toBe("彻底删除快照「基线」?一旦删除无法恢复。");
    expect(buildDefaultSnapshotName(new Date("2026-05-31T01:02:00.000Z"))).toBe("snap-2026-05-31-01-02");
  });

  it("builds create payloads and error messages", () => {
    expect(buildSnapshotCreatePayload("  基线  ", "  上线前  ")).toEqual({ name: "基线", note: "上线前" });
    expect(buildSnapshotCreatePayload("基线", "   ")).toEqual({ name: "基线", note: undefined });
    expect(getSnapshotErrorMessage(new Error("db down"))).toBe("db down");
    expect(getSnapshotErrorMessage("bad")).toBe("失败");
  });
});
