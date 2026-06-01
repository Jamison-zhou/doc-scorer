"use client";

import {
  buildRunLogsLatencyRows,
  buildRunLogsStatsSummary,
  buildRunLogsTokenCardState,
} from "./runLogsTableModel";
import type { RunLogsStatsData } from "./runLogsTableTypes";

export function RunLogsStatsPanel({
  stats,
  statsOpen,
  onToggle,
}: {
  stats: RunLogsStatsData | undefined;
  statsOpen: boolean;
  onToggle: () => void;
}) {
  return (
    <div className={`collapsible ${statsOpen ? "open" : "closed"}`} style={{ marginBottom: 14 }}>
      <div className="head" onClick={onToggle} style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", userSelect: "none" }}>
        <h4 style={{ margin: 0, fontFamily: "var(--font-display)", fontWeight: 400, fontSize: 18 }}>近 30 天统计</h4>
        <span className="chev mono" style={{ fontFamily: "var(--font-mono)", color: "var(--terra)", fontSize: 16, transition: "transform 200ms", transform: statsOpen ? "rotate(90deg)" : "rotate(0deg)" }}>›</span>
        <span className="sub" style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, color: "var(--ink-3)", marginLeft: 6 }}>
          {buildRunLogsStatsSummary(stats)}
        </span>
      </div>
      {statsOpen && (
        <div className="body" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 6 }}>
          <RunLogsVolumeCard stats={stats} />
          <RunLogsLatencyCard stats={stats} />
          <RunLogsTokenCard stats={stats} />
        </div>
      )}
    </div>
  );
}

function RunLogsVolumeCard({ stats }: { stats: RunLogsStatsData | undefined }) {
  return (
    <div className="mini-card at-card" style={{ padding: "16px 18px" }}>
      <div className="at-card-eyebrow">近 30 天检测量</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 12 }}>
        <span style={{ fontFamily: "var(--font-display)", fontSize: 36, lineHeight: 1, color: "var(--terra)" }}>
          {stats ? stats.total.toLocaleString() : "—"}
        </span>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-3)" }}>次</span>
      </div>
      {stats && stats.total > 0 && (
        <>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 14, fontSize: 11.5 }}>
            <span style={{ color: "var(--ink-3)" }}>完成</span>
            <span style={{ fontFamily: "var(--font-mono)", color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>
              {(100 - stats.failRate).toFixed(1)}%
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 4, fontSize: 11.5 }}>
            <span style={{ color: "var(--ink-3)" }}>失败</span>
            <span style={{ fontFamily: "var(--font-mono)", color: stats.failRate > 10 ? "var(--terra)" : "var(--ink)", fontVariantNumeric: "tabular-nums" }}>
              {stats.failRate.toFixed(1)}%
            </span>
          </div>
        </>
      )}
      <div style={{ marginTop: 10, fontSize: 10.5, color: "var(--ink-4)", fontFamily: "var(--font-mono)", letterSpacing: "0.04em" }}>
        所有检测请求 · 含失败
      </div>
    </div>
  );
}

function RunLogsLatencyCard({ stats }: { stats: RunLogsStatsData | undefined }) {
  return (
    <div className="mini-card at-card" style={{ padding: "16px 18px" }}>
      <div className="at-card-eyebrow">单次检测耗时</div>
      {buildRunLogsLatencyRows(stats).map((row) => (
        <div key={row.label} style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 10 }}>
          <span style={{ fontSize: 10.5, color: "var(--ink-3)", flex: 1, lineHeight: 1.3 }}>
            {row.label}
            <span style={{ marginLeft: 6, color: "var(--ink-4)", fontSize: 9.5 }}>{row.hint}</span>
          </span>
          <span style={{ fontFamily: "var(--font-display)", fontSize: 22, lineHeight: 1, color: "var(--terra)" }}>{row.value}</span>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-3)" }}>秒</span>
        </div>
      ))}
    </div>
  );
}

function RunLogsTokenCard({ stats }: { stats: RunLogsStatsData | undefined }) {
  const tokenState = buildRunLogsTokenCardState(stats);

  if (tokenState.state === "loading") {
    return (
      <div className="mini-card at-card" style={{ padding: "16px 18px" }}>
        <div className="at-card-eyebrow">AI 用量 · 30 天</div>
        <div style={{ fontSize: 11.5, color: "var(--ink-3)", marginTop: 8 }}>加载中…</div>
      </div>
    );
  }

  if (tokenState.state === "empty") {
    return (
      <div className="mini-card at-card" style={{ padding: "16px 18px" }}>
        <div className="at-card-eyebrow">AI 用量 · 30 天</div>
        <div style={{ fontSize: 11.5, color: "var(--ink-3)", marginTop: 8 }}>近 30 天没有 AI 调用记录</div>
      </div>
    );
  }

  const { usage } = tokenState;
  return (
    <div className="mini-card at-card" style={{ padding: "16px 18px" }}>
      <div className="at-card-eyebrow">AI 用量 · 30 天</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 12 }}>
        <span style={{ fontFamily: "var(--font-display)", fontSize: 28, lineHeight: 1, color: "var(--terra)" }}>{usage.totalLabel}</span>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-3)" }}>tokens 合计</span>
      </div>
      <div style={{ marginTop: 10, height: 6, borderRadius: 99, overflow: "hidden", background: "var(--paper-3)", display: "flex" }}>
        <span style={{ width: `${usage.inputPercent}%`, height: "100%", background: "var(--terra)" }} />
        <span style={{ width: `${usage.outputPercent}%`, height: "100%", background: "var(--ink-4)" }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 10.5, fontFamily: "var(--font-mono)", color: "var(--ink-3)" }}>
        <span><span style={{ color: "var(--terra)" }}>■</span> 输入 {usage.inputLabel}</span>
        <span><span style={{ color: "var(--ink-4)" }}>■</span> 输出 {usage.outputLabel}</span>
      </div>
    </div>
  );
}
