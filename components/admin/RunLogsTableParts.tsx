"use client";

import { buildRunLogsStatusChips } from "./runLogsTableModel";
import type { RunLogsCounts } from "./runLogsTableTypes";

export { RunLogsDataTable } from "./RunLogsDataTable";
export { RunLogsStatsPanel } from "./RunLogsStatsPanel";

export function RunLogsPageHead({ exportHref }: { exportHref: string }) {
  return (
    <div className="page-head">
      <div>
        <div className="at-eyebrow" style={{ marginBottom: 6 }}>
          <span className="at-eyebrow-rule" />
          <span>STUDIO · 运行日志</span>
        </div>
        <h1 className="page-title at-h2" style={{ fontFamily: "var(--font-display)", marginTop: 4 }}>运行日志</h1>
        <p className="page-sub" style={{ color: "var(--ink-3)", fontFamily: "var(--font-mono)", fontSize: 11.5 }}>所有检测记录 · 排查失败 · 追踪异常 · 分析趋势</p>
      </div>
      <div className="flex gap8">
        <a className="at-btn btn" href={exportHref}>
          导出 CSV
        </a>
      </div>
    </div>
  );
}

export function RunLogsFilterBar({
  q,
  onQueryChange,
  userFilter,
  onUserFilterChange,
  userOptions,
  statusFilter,
  onStatusFilterChange,
  counts,
  rowsCount,
  total,
}: {
  q: string;
  onQueryChange: (value: string) => void;
  userFilter: string;
  onUserFilterChange: (value: string) => void;
  userOptions: Array<{ id: string; name: string }>;
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
  counts: RunLogsCounts;
  rowsCount: number;
  total: number;
}) {
  return (
    <div className="filter-bar" style={{ marginTop: 12 }}>
      <input
        className="at-input input search"
        style={{
          borderRadius: "999px",
          padding: "7px 18px 7px 38px",
          backgroundPosition: "14px center",
        }}
        placeholder="按 文件名 / 用户 / 检测 ID 搜索"
        value={q}
        onChange={(e) => onQueryChange(e.target.value)}
      />
      <span style={{ width: 1, height: 18, background: "var(--line)" }} />
      <select className="select" value={userFilter} onChange={(e) => onUserFilterChange(e.target.value)}>
        <option value="all">全部用户</option>
        {userOptions.map((u) => (
          <option key={u.id} value={u.id}>{u.name}</option>
        ))}
      </select>
      <span className="muted" style={{ fontSize: 11.5, marginLeft: 8 }}>状态</span>
      <div className="chip-row">
        {buildRunLogsStatusChips(counts).map((chip) => (
          <button
            key={chip.key}
            type="button"
            className={`chip ${statusFilter === chip.key ? "on" : ""}`}
            onClick={() => onStatusFilterChange(chip.key)}
          >
            {chip.label}<span className="n tnum">{chip.count}</span>
          </button>
        ))}
      </div>
      <span className="spacer" />
      <span className="muted" style={{ fontSize: 11.5 }}>{rowsCount} / {total}</span>
    </div>
  );
}

export function RunLogsFootnote() {
  return (
    <div className="muted" style={{ fontSize: 11.5, marginTop: 14, lineHeight: 1.7 }}>
      · 点击任意行查看检测详情和 AI 通话记录。<br />
      · 失败行已经按检测项自检阶段定位错误,详情页可看到完整 AI 通话记录。<br />
      · 「导出 CSV」按当前筛选条件从服务端导出(最多 5000 条)。
    </div>
  );
}
