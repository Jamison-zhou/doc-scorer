import { describe, expect, it } from "vitest";
import {
  buildSnapshotDeleteArgs,
  buildSnapshotDetailBody,
  buildSnapshotDetailQuery,
  buildSnapshotDetailNotFoundBody,
  buildSnapshotDeletedBody,
} from "./snapshotDetailRouteModel";

describe("snapshotDetailRouteModel", () => {
  it("builds detail and delete database args", () => {
    expect(buildSnapshotDetailQuery("snap_1")).toEqual({ where: { id: "snap_1" } });
    expect(buildSnapshotDeleteArgs("snap_1")).toEqual({ where: { id: "snap_1" } });
  });

  it("builds not-found and delete success bodies", () => {
    expect(buildSnapshotDetailNotFoundBody()).toEqual({ error: "NOT_FOUND" });
    expect(buildSnapshotDeletedBody()).toEqual({ ok: true });
  });

  it("serializes snapshot detail rows", () => {
    expect(
      buildSnapshotDetailBody({
        id: "snap_1",
        name: "Baseline",
        note: "Ready",
        is_auto: false,
        created_by: "admin@example.com",
        created_at: new Date("2026-05-31T00:00:00.000Z"),
        llm_config: { provider: "openai" },
        detector_versions: { d0_holistic: "v1.0" },
      }),
    ).toEqual({
      id: "snap_1",
      name: "Baseline",
      note: "Ready",
      is_auto: false,
      created_by: "admin@example.com",
      created_at: "2026-05-31T00:00:00.000Z",
      llm_config: { provider: "openai" },
      detector_versions: { d0_holistic: "v1.0" },
    });
  });
});
