"use client";

import Link from "next/link";
import {
  CASE_OUTCOME_COLOR,
  CASE_OUTCOME_LBL,
  type HistoryRun,
  type MyCasesItem,
} from "./historyListModel";

interface HistoryCaseCellProps {
  run: HistoryRun;
  caseInfo: MyCasesItem | null;
}

export function HistoryCaseCell({ run, caseInfo }: HistoryCaseCellProps) {
  if (!caseInfo) {
    if (run.status !== "completed") {
      return <span className="muted-2" style={{ fontSize: 11 }}>—</span>;
    }
    if (run.severity && run.severity.high > 0) {
      return (
        <span className="muted-2" style={{ fontSize: 11 }} title="还有高级别问题未修复,所以没有自动归档为案例">
          未归档
        </span>
      );
    }
    return <span className="muted-2" style={{ fontSize: 11 }}>—</span>;
  }

  return (
    <Link
      href={`/detect/${run.runId}`}
      style={{ textDecoration: "none", display: "inline-flex", gap: 6, alignItems: "center" }}
      onClick={(event) => event.stopPropagation()}
      title="已归档为案例(点击查看检测报告)"
    >
      <span
        style={{
          padding: "1px 6px",
          fontSize: 10.5,
          fontWeight: 500,
          borderRadius: "var(--r)",
          color: CASE_OUTCOME_COLOR[caseInfo.outcome],
          border: `1px solid ${CASE_OUTCOME_COLOR[caseInfo.outcome]}`,
        }}
      >
        {CASE_OUTCOME_LBL[caseInfo.outcome]}
      </span>
      {caseInfo.hasSolution && (
        <span title="已挂方案" style={{ color: "var(--ok)", fontSize: 11 }}>
          📎
        </span>
      )}
    </Link>
  );
}
