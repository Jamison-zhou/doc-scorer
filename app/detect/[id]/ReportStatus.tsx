"use client";

import * as React from "react";

export function AdoptionBadge({
  adoptionRate, prevTotalIssues,
}: {
  adoptionRate: number | null;
  prevTotalIssues: number | null;
}) {
  if (adoptionRate === null) return null;
  const pct = Math.round(adoptionRate * 100);
  const total = prevTotalIssues ?? 0;
  const resolved = Math.round(adoptionRate * total);

  let tagCls: string;
  let text: string;
  if (pct >= 80) {
    tagCls = "at-tag-ok";
    text = `本次解决 ${resolved}/${total} 项 — 上次的建议大部分采纳了`;
  } else if (pct >= 50) {
    tagCls = "at-tag-mid";
    text = `本次解决 ${resolved}/${total} 项 — 部分建议未落实`;
  } else {
    tagCls = "at-tag-fail";
    text = `本次解决 ${resolved}/${total} 项 — 多数建议未采纳,重点检查这 ${total - resolved} 条`;
  }

  return (
    <div style={{ marginBottom: 12 }}>
      <span className={`at-tag ${tagCls}`} style={{ fontSize: 12.5, padding: "5px 14px" }}>{text}</span>
    </div>
  );
}

export function ProgressPanel({
  runVersion, currentTotal, prevTotal,
}: {
  runVersion: number | null;
  currentTotal: number;
  prevTotal: number | null;
}) {
  if (runVersion === null || runVersion <= 1 || prevTotal === null) return null;
  const diff = currentTotal - prevTotal;
  const absDiff = Math.abs(diff);

  return (
    <div className="at-card" style={{
      marginTop: 24, padding: "14px 20px",
      display: "flex", alignItems: "center", gap: 10, fontSize: 13,
    }}>
      <span className="mono" style={{
        fontSize: 10, fontWeight: 600, color: "var(--ink-3)",
        textTransform: "uppercase", letterSpacing: "0.06em", flexShrink: 0,
      }}>版本进度</span>
      <span style={{ color: "var(--ink-2)" }}>
        本文档第{" "}
        <strong style={{ color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>{runVersion}</strong>{" "}
        版,较上版问题数
        {diff === 0 ? (
          <span style={{ color: "var(--ink-2)", marginLeft: 4 }}>持平</span>
        ) : (
          <span style={{
            marginLeft: 4,
            color: diff < 0 ? "var(--sage)" : "var(--terra)",
            fontVariantNumeric: "tabular-nums",
          }}>
            {diff < 0 ? "↓" : "↑"} {absDiff}（{diff < 0 ? "下降" : "上升"}）
          </span>
        )}
      </span>
    </div>
  );
}

export function DeleteButton({ runId }: { runId: string }) {
  const [busy, setBusy] = React.useState(false);
  async function onDelete(): Promise<void> {
    if (!confirm("确认删除这次检测?\n你将不再看到这条记录(管理员仍能在后台排查)。")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/detect/${runId}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      window.location.href = "/history";
    } catch (e) {
      alert(e instanceof Error ? e.message : "删除失败");
      setBusy(false);
    }
  }
  return (
    <button
      className="at-btn"
      style={{ color: "var(--danger)", borderColor: "oklch(0.85 0.10 30)" }}
      type="button"
      onClick={onDelete}
      disabled={busy}
    >
      {busy ? "删除中…" : "删除"}
    </button>
  );
}
