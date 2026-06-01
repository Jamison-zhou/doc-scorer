"use client";

import * as React from "react";
import type { DiffResp } from "./runActionsTypes";
import { getDeltaMetricMeta } from "./runActionsModel";

type DiffItem = { id: string; detector: string; severity: string; message: string };

export function DiffModal({ data, onClose }: { data: DiffResp; onClose: () => void }) {
  React.useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "oklch(0.20 0.02 260 / 0.32)",
        display: "grid",
        placeItems: "center",
        zIndex: 100,
        padding: "40px 20px",
      }}
    >
      <div className="modal at-card" onClick={(event) => event.stopPropagation()} style={{ width: 560 }}>
        <div className="modal-head">
          <h3>跟上一次完成的检测对比</h3>
          <button className="x" type="button" onClick={onClose} aria-label="关闭">
            <svg className="icn" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
              <path d="M6 6l12 12M6 18 18 6" />
            </svg>
          </button>
        </div>
        <div className="modal-body">
          {!data.has_previous ? (
            <div className="banner info">
              这是同一文件的首次已完成检测，没有上一次可对比。
            </div>
          ) : (
            <DiffSummary data={data} />
          )}
        </div>
        <div className="modal-foot">
          <span className="spacer" />
          <button className="btn primary at-btn at-btn-solid" type="button" onClick={onClose}>
            知道了
          </button>
        </div>
      </div>
    </div>
  );
}

function DiffSummary({ data }: { data: DiffResp }) {
  const diff = data.diff;
  if (!diff || !data.previous) {
    return <div className="banner info">没有可展示的对比明细。</div>;
  }

  return (
    <>
      <div className="muted-2" style={{ fontSize: 11.5, marginBottom: 12 }}>
        对比基准: 检测记录 <span className="mono">{data.previous.id.slice(0, 12)}</span> ·
        完成时间 <span className="mono">{data.previous.completed_at?.slice(0, 16) ?? "-"}</span>
      </div>

      <div className="metrics-row" style={{ marginBottom: 16 }}>
        <DeltaMetric label="总数变化" delta={diff.summary.delta_total} />
        <DeltaMetric label="高变化" delta={diff.summary.delta_high} highSev />
        <DeltaMetric label="中变化" delta={diff.summary.delta_mid} />
        <DeltaMetric label="低变化" delta={diff.summary.delta_low} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 14 }}>
        <DiffStat label="新增" count={diff.summary.added_count} color="var(--high)" />
        <DiffStat label="消失" count={diff.summary.removed_count} color="var(--ok)" />
        <DiffStat label="未改" count={diff.summary.persisted_count} color="var(--ink-3)" />
      </div>

      {diff.added.length > 0 && (
        <details open style={{ marginBottom: 10 }}>
          <summary style={{ fontSize: 12, fontWeight: 600, color: "var(--high)", cursor: "pointer" }}>
            新增 {diff.added.length} 条: 改写后引入了新问题
          </summary>
          <DiffList items={diff.added} />
        </details>
      )}

      {diff.removed.length > 0 && (
        <details open style={{ marginBottom: 10 }}>
          <summary style={{ fontSize: 12, fontWeight: 600, color: "var(--ok)", cursor: "pointer" }}>
            消失 {diff.removed.length} 条: 改写有效
          </summary>
          <DiffList items={diff.removed} />
        </details>
      )}

      {diff.summary.persisted_count > 0 && (
        <p className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>
          仍有 {diff.summary.persisted_count} 条问题没有解决。
        </p>
      )}
    </>
  );
}

function DeltaMetric({ label, delta, highSev }: { label: string; delta: number; highSev?: boolean }) {
  const { sign, color } = getDeltaMetricMeta(delta, highSev);
  return (
    <div className="metric">
      <div className="lbl">{label}</div>
      <div className="v" style={{ color }}>{sign}{delta}</div>
    </div>
  );
}

function DiffStat({ label, count, color }: { label: string; count: number; color: string }) {
  return (
    <div className="panel" style={{ padding: "8px 12px", textAlign: "center" }}>
      <div style={{ fontSize: 11, color: "var(--ink-3)" }}>{label}</div>
      <div className="mono tnum" style={{ fontSize: 18, fontWeight: 600, color, marginTop: 2 }}>{count}</div>
    </div>
  );
}

function DiffList({ items }: { items: DiffItem[] }) {
  return (
    <ul style={{ margin: "6px 0 0 0", padding: 0, listStyle: "none", maxHeight: 160, overflowY: "auto" }}>
      {items.slice(0, 30).map((item) => (
        <li
          key={item.id}
          style={{
            padding: "6px 10px",
            borderBottom: "1px solid var(--line-soft, var(--line))",
            fontSize: 11.5,
          }}
        >
          <span className="mono" style={{ fontSize: 10, color: "var(--ink-3)", marginRight: 6 }}>
            [{item.severity.toUpperCase()}] {item.detector.split("_")[0]}
          </span>
          <span style={{ color: "var(--ink-2)" }}>
            {item.message.slice(0, 90)}{item.message.length > 90 ? "..." : ""}
          </span>
        </li>
      ))}
      {items.length > 30 && (
        <li style={{ padding: "6px 10px", fontSize: 11, color: "var(--ink-3)" }}>
          还有 {items.length - 30} 条
        </li>
      )}
    </ul>
  );
}
