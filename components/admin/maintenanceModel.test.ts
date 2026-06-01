import { describe, expect, it } from "vitest";
import {
  MAINTENANCE_ACTIONS,
  buildCancelLogMessage,
  buildFailureLogMessage,
  buildMaintenanceRequestBody,
  buildNoCandidateLogMessage,
  buildOverviewConfirmMessage,
  buildSecondConfirmMessage,
  buildSuccessLogMessage,
  clampMaintenanceDays,
  getCandidateCount,
  prependMaintenanceLog,
} from "./maintenanceModel";
import type { MaintenanceCandidates } from "./maintenanceTypes";

const candidates: MaintenanceCandidates = {
  files_older_than_30d: 7,
  traces_older_than_30d: 11,
  login_attempts_older_than_30d: 13,
  orphan_solutions: 17,
};

describe("maintenanceModel", () => {
  it("clamps maintenance day input to the supported range", () => {
    expect(clampMaintenanceDays("0")).toBe(1);
    expect(clampMaintenanceDays("999")).toBe(365);
    expect(clampMaintenanceDays("bad")).toBe(30);
  });

  it("reads candidate counts from the action mapping", () => {
    expect(getCandidateCount(candidates, MAINTENANCE_ACTIONS[0])).toBe(7);
  });

  it("formats maintenance log messages", () => {
    expect(buildNoCandidateLogMessage(MAINTENANCE_ACTIONS[0])).toBe("清理过期文档:没有需要处理的");
    expect(buildCancelLogMessage(MAINTENANCE_ACTIONS[1])).toBe("清理 AI 通话记录(彻底删,不可恢复):已取消(二次确认未通过)");
    expect(buildSuccessLogMessage(MAINTENANCE_ACTIONS[2], 3)).toContain("已处理 3 条");
    expect(buildFailureLogMessage(MAINTENANCE_ACTIONS[2], new Error("db down"))).toContain("失败:db down");
  });

  it("formats the destructive confirmation prompts", () => {
    expect(buildOverviewConfirmMessage(MAINTENANCE_ACTIONS[0], 7, 30)).toContain("待处理:7 条(按 30 天阈值)");
    expect(buildSecondConfirmMessage(7)).toContain("请输入 DELETE 确认执行");
  });

  it("builds the maintenance request body required by the API", () => {
    expect(buildMaintenanceRequestBody(MAINTENANCE_ACTIONS[3], 30)).toEqual({
      action: "gc_orphan_solutions",
      days: 30,
      confirm: true,
    });
  });

  it("prepends operation logs and keeps the latest 20 entries", () => {
    const existing = Array.from({ length: 20 }, (_, index) => ({
      t: `10:${index}`,
      msg: `log-${index}`,
      ok: true,
    }));

    const logs = prependMaintenanceLog(existing, "new-log", false, "11:00");

    expect(logs).toHaveLength(20);
    expect(logs[0]).toEqual({ t: "11:00", msg: "new-log", ok: false });
    expect(logs.at(-1)?.msg).toBe("log-18");
  });
});
