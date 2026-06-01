"use client";

import * as React from "react";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";
import { MaintenanceActionList } from "./MaintenanceActionList";
import { MaintenanceLogView } from "./MaintenanceLogView";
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
import type {
  MaintenanceAction,
  MaintenanceCandidatesResponse,
  MaintenanceLogEntry,
} from "./maintenanceTypes";

export function MaintenancePanel() {
  const { data, mutate } = useSWR<MaintenanceCandidatesResponse>("/api/admin/maintenance", swrFetcher, {
    revalidateOnFocus: false,
  });
  const [running, setRunning] = React.useState<MaintenanceAction["key"] | null>(null);
  const [log, setLog] = React.useState<MaintenanceLogEntry[]>([]);
  const [days, setDays] = React.useState(30);

  function addLog(msg: string, ok: boolean) {
    setLog((current) => prependMaintenanceLog(current, msg, ok, new Date().toLocaleTimeString()));
  }

  async function run(action: MaintenanceAction) {
    const candidate = getCandidateCount(data?.candidates, action);
    if (candidate === 0) {
      addLog(buildNoCandidateLogMessage(action), true);
      return;
    }

    if (!window.confirm(buildOverviewConfirmMessage(action, candidate, days))) return;

    const typed = window.prompt(buildSecondConfirmMessage(candidate), "");
    if (typed !== "DELETE") {
      addLog(buildCancelLogMessage(action), false);
      return;
    }

    setRunning(action.key);
    try {
      const res = await fetch("/api/admin/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // 后端 #25: confirm: true 必传,缺则 400
        body: JSON.stringify(buildMaintenanceRequestBody(action, days)),
      });
      const result = (await res.json()) as { ok?: boolean; affected?: number; error?: string; message?: string };
      if (!res.ok) throw new Error(result.message ?? result.error ?? `HTTP ${res.status}`);
      addLog(buildSuccessLogMessage(action, result.affected ?? 0), true);
      void mutate();
    } catch (error) {
      addLog(buildFailureLogMessage(action, error), false);
    } finally {
      setRunning(null);
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>STUDIO · 数据维护</span>
          </div>
          <h1 className="page-title at-h2" style={{ fontFamily: "var(--font-display)", marginTop: 4 }}>
            数据清理与维护
          </h1>
          <p
            className="page-sub"
            style={{ color: "var(--ink-3)", fontFamily: "var(--font-mono)", fontSize: 11.5 }}
          >
            手动清理过期数据 · 带&quot;彻底删除&quot;标记的操作不可恢复,请慎用
          </p>
        </div>
        <div className="flex gap8" style={{ alignItems: "center" }}>
          <span style={{ fontSize: 12, color: "var(--ink-3)", fontFamily: "var(--font-mono)" }}>
            清理多少天前的数据
          </span>
          <input
            className="at-input"
            type="number"
            value={days}
            onChange={(event) => setDays(clampMaintenanceDays(event.target.value))}
            style={{ width: 88, textAlign: "center", padding: "7px 14px" }}
          />
        </div>
      </div>

      <MaintenanceActionList
        actions={MAINTENANCE_ACTIONS}
        candidates={data?.candidates}
        running={running}
        onRun={(action) => void run(action)}
      />

      <MaintenanceLogView logs={log} />
    </div>
  );
}
