"use client";

/**
 * RunActions —— admin run detail 页的 [diff 上一次] [重跑] 操作组
 *
 * - diff:GET /api/runs/[id]/diff — 弹 modal 显示 added/removed/persisted summary
 * - 重跑:POST /api/runs/[id]/rerun — 拿 newRunId 跳到新 run 详情页
 */

import * as React from "react";
import { useRouter } from "next/navigation";

interface DiffResp {
  has_previous: boolean;
  previous?: { id: string; completed_at: string | null };
  diff?: {
    summary: {
      delta_total: number;
      delta_high: number;
      delta_mid: number;
      delta_low: number;
      added_count: number;
      removed_count: number;
      persisted_count: number;
    };
    added: Array<{ id: string; detector: string; severity: string; message: string }>;
    removed: Array<{ id: string; detector: string; severity: string; message: string }>;
  };
}

export function RunActions({ runId }: { runId: string }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<"diff" | "rerun" | null>(null);
  const [diffModal, setDiffModal] = React.useState<DiffResp | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  async function fetchDiff(): Promise<void> {
    setBusy("diff");
    setErr(null);
    try {
      const res = await fetch(`/api/runs/${runId}/diff`);
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error ?? `HTTP ${res.status}`);
      }
      const j = (await res.json()) as DiffResp;
      setDiffModal(j);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "对比失败");
    } finally {
      setBusy(null);
    }
  }

  async function rerun(): Promise<void> {
    if (!confirm("用同一份文件重新跑一次检测?\n会创建新的检测记录,旧记录不动。")) return;
    setBusy("rerun");
    setErr(null);
    try {
      const res = await fetch(`/api/runs/${runId}/rerun`, { method: "POST" });
      const j = (await res.json()) as { ok?: boolean; newRunId?: string; message?: string };
      if (!res.ok || !j.newRunId) {
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      // 跳到新检测详情页
      router.push(`/admin/runlogs/${j.newRunId}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "重新检测失败");
      setBusy(null);
    }
  }

  return (
    <>
      <button className="btn at-btn" type="button" disabled={busy !== null} onClick={fetchDiff}>
        {busy === "diff" ? "对比中…" : "对比上一次检测"}
      </button>
      <button className="btn primary at-btn at-btn-solid" type="button" disabled={busy !== null} onClick={rerun}>
        {busy === "rerun" ? "排队中…" : "重新检测"}
      </button>
      {err && (
        <span style={{ marginLeft: 8, fontSize: 12, color: "var(--terra)" }}>{err}</span>
      )}
      {diffModal && <DiffModal data={diffModal} onClose={() => setDiffModal(null)} />}
    </>
  );
}

function DiffModal({ data, onClose }: { data: DiffResp; onClose: () => void }) {
  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0,
        background: "oklch(0.20 0.02 260 / 0.32)",
        display: "grid", placeItems: "center",
        zIndex: 100, padding: "40px 20px",
      }}
    >
      <div className="modal at-card" onClick={(e) => e.stopPropagation()} style={{ width: 560 }}>
        <div className="modal-head">
          <h3>跟上一次完成的检测对比</h3>
          <button className="x" type="button" onClick={onClose}>
            <svg className="icn" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
              <path d="M6 6l12 12M6 18 18 6" />
            </svg>
          </button>
        </div>
        <div className="modal-body">
          {!data.has_previous ? (
            <div className="banner info">
              这是同一文件的**首次**已完成检测,没有上一次可对比。
            </div>
          ) : (
            <>
              <div className="muted-2" style={{ fontSize: 11.5, marginBottom: 12 }}>
                对比基准:检测记录 <span className="mono">{data.previous!.id.slice(0, 12)}</span> ·
                完成时间 <span className="mono">{data.previous!.completed_at?.slice(0, 16) ?? "—"}</span>
              </div>

              <div className="metrics-row" style={{ marginBottom: 16 }}>
                <DeltaMetric label="总数变化" delta={data.diff!.summary.delta_total} />
                <DeltaMetric label="高变化" delta={data.diff!.summary.delta_high} highSev />
                <DeltaMetric label="中变化" delta={data.diff!.summary.delta_mid} />
                <DeltaMetric label="低变化" delta={data.diff!.summary.delta_low} />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 14 }}>
                <DiffStat label="新增" count={data.diff!.summary.added_count} color="var(--high)" />
                <DiffStat label="消失" count={data.diff!.summary.removed_count} color="var(--ok)" />
                <DiffStat label="未改" count={data.diff!.summary.persisted_count} color="var(--ink-3)" />
              </div>

              {data.diff!.added.length > 0 && (
                <details open style={{ marginBottom: 10 }}>
                  <summary style={{ fontSize: 12, fontWeight: 600, color: "var(--high)", cursor: "pointer" }}>
                    新增 {data.diff!.added.length} 条(改写后引入了新问题)
                  </summary>
                  <DiffList items={data.diff!.added} />
                </details>
              )}

              {data.diff!.removed.length > 0 && (
                <details open style={{ marginBottom: 10 }}>
                  <summary style={{ fontSize: 12, fontWeight: 600, color: "var(--ok)", cursor: "pointer" }}>
                    消失 {data.diff!.removed.length} 条(改写有效)
                  </summary>
                  <DiffList items={data.diff!.removed} />
                </details>
              )}

              {data.diff!.summary.persisted_count > 0 && (
                <p className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>
                  💡 仍有 {data.diff!.summary.persisted_count} 条问题没解决(上次有,这次还有)。
                </p>
              )}
            </>
          )}
        </div>
        <div className="modal-foot">
          <span className="spacer" />
          <button className="btn primary at-btn at-btn-solid" type="button" onClick={onClose}>知道了</button>
        </div>
      </div>
    </div>
  );
}

function DeltaMetric({ label, delta, highSev }: { label: string; delta: number; highSev?: boolean }) {
  const sign = delta > 0 ? "+" : delta < 0 ? "" : "";
  const color = delta > 0
    ? (highSev ? "var(--high)" : "var(--warn)")
    : delta < 0
      ? "var(--ok)"
      : "var(--ink-3)";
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

function DiffList({ items }: { items: Array<{ id: string; detector: string; severity: string; message: string }> }) {
  return (
    <ul style={{ margin: "6px 0 0 0", padding: 0, listStyle: "none", maxHeight: 160, overflowY: "auto" }}>
      {items.slice(0, 30).map((i) => (
        <li
          key={i.id}
          style={{
            padding: "6px 10px",
            borderBottom: "1px solid var(--line-soft, var(--line))",
            fontSize: 11.5,
          }}
        >
          <span className="mono" style={{ fontSize: 10, color: "var(--ink-3)", marginRight: 6 }}>
            [{i.severity.toUpperCase()}] {i.detector.split("_")[0]}
          </span>
          <span style={{ color: "var(--ink-2)" }}>{i.message.slice(0, 90)}{i.message.length > 90 ? "…" : ""}</span>
        </li>
      ))}
      {items.length > 30 && (
        <li style={{ padding: "6px 10px", fontSize: 11, color: "var(--ink-3)" }}>
          … 还有 {items.length - 30} 条
        </li>
      )}
    </ul>
  );
}
