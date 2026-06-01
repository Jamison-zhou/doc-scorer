import { describe, expect, it } from "vitest";
import {
  CURRENT_DETECTOR_VERSIONS,
  buildSnapshotCreateData,
  buildSnapshotCreatedBody,
  buildSnapshotInvalidInputBody,
  buildSnapshotListBody,
  getSnapshotCreatedBy,
  isSnapshotNameTakenError,
  parseSnapshotCreateBody,
} from "./snapshotsRouteModel";

describe("admin snapshots route model", () => {
  it("parses snapshot create bodies and rejects invalid names", () => {
    const parsed = parseSnapshotCreateBody({ name: "  版本 A  ", note: "  说明  " });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({ name: "版本 A", note: "说明" });
    }

    expect(parseSnapshotCreateBody({ name: "" }).success).toBe(false);
    expect(parseSnapshotCreateBody({ name: "x".repeat(81) }).success).toBe(false);
  });

  it("builds error and response bodies", () => {
    expect(buildSnapshotInvalidInputBody()).toEqual({ error: "INVALID_INPUT" });
    expect(buildSnapshotInvalidInputBody("bad")).toEqual({ error: "INVALID_INPUT", message: "bad" });
    expect(buildSnapshotCreatedBody({ id: "s1" })).toEqual({ ok: true, id: "s1" });
    expect(buildSnapshotListBody([{ id: "s1" }])).toEqual({ items: [{ id: "s1" }] });
  });

  it("derives creator labels from session users", () => {
    expect(getSnapshotCreatedBy({ email: "admin@example.com", name: "Admin" })).toBe("admin@example.com");
    expect(getSnapshotCreatedBy({ email: null, name: "Admin" })).toBe("Admin");
    expect(getSnapshotCreatedBy({ email: null, name: null })).toBe("admin");
  });

  it("builds snapshot create payloads with frozen detector versions", () => {
    const data = buildSnapshotCreateData(
      { name: "版本 A", note: "说明" },
      { provider: "openai", model: "gpt-4.1" },
      "admin@example.com",
    );

    expect(CURRENT_DETECTOR_VERSIONS).toMatchObject({ d0_holistic: "v1.0" });
    expect(data).toEqual({
      name: "版本 A",
      note: "说明",
      dictionaries: {},
      llm_config: { provider: "openai", model: "gpt-4.1" },
      detector_versions: CURRENT_DETECTOR_VERSIONS,
      is_auto: false,
      created_by: "admin@example.com",
    });
  });

  it("detects Prisma unique-name errors", () => {
    expect(isSnapshotNameTakenError({ code: "P2002" })).toBe(true);
    expect(isSnapshotNameTakenError({ code: "P2025" })).toBe(false);
    expect(isSnapshotNameTakenError(null)).toBe(false);
  });
});
