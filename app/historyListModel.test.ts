import { describe, expect, it } from "vitest";
import {
  buildCaseByRunId,
  filterHistoryRunsByStatus,
  formatHistoryRelativeTime,
  historyAtTagClass,
  historyBadgeClass,
  type HistoryRun,
  type MyCasesItem,
} from "./historyListModel";

const runs: HistoryRun[] = [
  {
    runId: "completed-run",
    projectName: "已完成项目",
    status: "completed",
    uploadedAt: "2026-05-30T10:00:00.000Z",
  },
  {
    runId: "failed-run",
    projectName: "失败项目",
    status: "failed",
    uploadedAt: "2026-05-30T09:00:00.000Z",
  },
];

describe("historyListModel", () => {
  it("filters runs by optional status", () => {
    expect(filterHistoryRunsByStatus(runs, undefined).map((run) => run.runId)).toEqual([
      "completed-run",
      "failed-run",
    ]);
    expect(filterHistoryRunsByStatus(runs, "completed").map((run) => run.runId)).toEqual([
      "completed-run",
    ]);
  });

  it("maps status to legacy badge and atelier tag classes", () => {
    expect(historyBadgeClass("completed")).toBe("ok");
    expect(historyBadgeClass("running")).toBe("run");
    expect(historyBadgeClass("queued")).toBe("queue");
    expect(historyBadgeClass("failed")).toBe("fail");

    expect(historyAtTagClass("completed")).toBe("at-tag at-tag-ok");
    expect(historyAtTagClass("running")).toBe("at-tag at-tag-q");
    expect(historyAtTagClass("queued")).toBe("at-tag at-tag-q");
    expect(historyAtTagClass("failed")).toBe("at-tag at-tag-fail");
  });

  it("formats relative upload times with an injected clock", () => {
    expect(formatHistoryRelativeTime("2026-05-30T10:00:30.000Z", Date.parse("2026-05-30T10:01:00.000Z"))).toBe("刚刚");
    expect(formatHistoryRelativeTime("2026-05-30T09:30:00.000Z", Date.parse("2026-05-30T10:00:00.000Z"))).toBe("30 分钟前");
    expect(formatHistoryRelativeTime("2026-05-30T07:00:00.000Z", Date.parse("2026-05-30T10:00:00.000Z"))).toBe("3 小时前");
    expect(formatHistoryRelativeTime("2026-05-27T10:00:00.000Z", Date.parse("2026-05-30T10:00:00.000Z"))).toBe("3 天前");
    expect(formatHistoryRelativeTime("2026-04-01T10:00:00.000Z", Date.parse("2026-05-30T10:00:00.000Z"))).toBe("2026-04-01");
  });

  it("indexes case items only when they have a run id", () => {
    const cases: MyCasesItem[] = [
      {
        caseId: "case-a",
        runId: "completed-run",
        title: "案例 A",
        outcome: "standard",
        hasSolution: true,
        createdAt: "2026-05-30T10:00:00.000Z",
      },
      {
        caseId: "case-b",
        runId: null,
        title: "案例 B",
        outcome: "draft",
        hasSolution: false,
        createdAt: "2026-05-30T10:00:00.000Z",
      },
    ];

    const byRunId = buildCaseByRunId(cases);

    expect(byRunId.get("completed-run")?.caseId).toBe("case-a");
    expect(byRunId.size).toBe(1);
  });
});
