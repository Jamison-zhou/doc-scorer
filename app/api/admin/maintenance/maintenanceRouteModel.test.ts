import { describe, expect, it } from "vitest";
import {
  buildAffectedBody,
  buildConfirmRequiredBody,
  buildInvalidInputBody,
  buildMaintenanceCandidatesBody,
  buildMaintenanceLogLine,
  getCutoffDate,
  getMaintenanceOperator,
  getOrphanSolutionIds,
  parseMaintenanceBody,
} from "./maintenanceRouteModel";

describe("admin maintenance route model", () => {
  it("parses maintenance body defaults and rejects invalid input", () => {
    const parsed = parseMaintenanceBody({ action: "gc_files" });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({ action: "gc_files", days: 30 });
    }

    expect(parseMaintenanceBody({ action: "delete_everything" }).success).toBe(false);
    expect(parseMaintenanceBody({ action: "purge_traces", days: 0 }).success).toBe(false);
    expect(parseMaintenanceBody({ action: "purge_traces", days: 366 }).success).toBe(false);
  });

  it("builds invalid input and confirm-required bodies", () => {
    const cutoff = new Date("2026-05-01T00:00:00.000Z");

    expect(buildInvalidInputBody()).toEqual({ error: "INVALID_INPUT" });
    expect(buildInvalidInputBody("bad action")).toEqual({ error: "INVALID_INPUT", message: "bad action" });
    expect(buildConfirmRequiredBody("gc_files", cutoff)).toEqual({
      error: "CONFIRM_REQUIRED",
      message: "破坏性操作需二次确认 (传 confirm: true)。action=gc_files 将影响 2026-05-01T00:00:00.000Z 之前的数据。",
    });
  });

  it("derives cutoff dates and operator names", () => {
    const now = Date.UTC(2026, 4, 31, 0, 0, 0);

    expect(getCutoffDate(1, now).toISOString()).toBe("2026-05-30T00:00:00.000Z");
    expect(getMaintenanceOperator({ email: "admin@example.com", name: "Admin" })).toBe("admin@example.com");
    expect(getMaintenanceOperator({ email: null, name: "Admin" })).toBe("Admin");
    expect(getMaintenanceOperator({ email: null, name: null })).toBe("admin");
  });

  it("builds audit log lines and small response payloads", () => {
    const cutoff = new Date("2026-05-01T00:00:00.000Z");

    expect(buildMaintenanceLogLine("purge_traces", cutoff, "admin@example.com")).toBe(
      "[maintenance] CONFIRMED purge_traces cutoff=2026-05-01T00:00:00.000Z by=admin@example.com",
    );
    expect(buildAffectedBody(3)).toEqual({ ok: true, affected: 3 });
    expect(getOrphanSolutionIds([{ id: "s1" }, { id: "s2" }])).toEqual(["s1", "s2"]);
  });

  it("builds maintenance candidate stat responses", () => {
    expect(buildMaintenanceCandidatesBody(1, 2, 3, 4)).toEqual({
      candidates: {
        files_older_than_30d: 1,
        traces_older_than_30d: 2,
        login_attempts_older_than_30d: 3,
        orphan_solutions: 4,
      },
    });
  });
});
