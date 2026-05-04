"use client";

import * as React from "react";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";

interface Snapshot {
  id: string;
  name: string;
  note: string | null;
  is_auto: boolean;
  created_by: string;
  created_at: string;
  detector_versions: Record<string, string>;
}

export function SnapshotsPanel({ initial }: { initial: Snapshot[] }) {
  const { data, mutate } = useSWR<{ items: Snapshot[] }>("/api/admin/snapshots", swrFetcher, {
    fallbackData: { items: initial },
    revalidateOnFocus: false,
  });
  const items = data?.items ?? initial;
  const [createOpen, setCreateOpen] = React.useState(false);

  async function del(s: Snapshot) {
    if (!confirm(`硬删快照「${s.name}」?不可恢复。`)) return;
    await fetch(`/api/admin/snapshots/${s.id}`, { method: "DELETE" });
    void mutate();
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">配置快照</h1>
          <p className="page-sub">
            冻结当前 active LLMConfig + detector_versions,共 <b>{items.length}</b> 条。 出问题时能追溯当时配置。
          </p>
        </div>
        <button type="button" className="btn primary" onClick={() => setCreateOpen(true)}>
          + 新建快照
        </button>
      </div>

      <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
        <table className="tbl">
          <thead>
            <tr>
              <th style={{ width: "24%" }}>名称</th>
              <th style={{ width: "30%" }}>备注</th>
              <th style={{ width: "16%" }}>detector 版本</th>
              <th style={{ width: "10%" }}>来源</th>
              <th style={{ width: "12%" }}>创建</th>
              <th style={{ width: "8%", textAlign: "right" }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr><td colSpan={6} style={{ textAlign: "center", padding: "40px 20px", color: "var(--ink-3)" }}>
                暂无快照 — 点 [+ 新建快照] 冻结当前配置
              </td></tr>
            ) : items.map((s) => (
              <tr key={s.id}>
                <td><b>{s.name}</b></td>
                <td className="muted-2" style={{ fontSize: 11.5 }}>{s.note ?? "—"}</td>
                <td className="mono" style={{ fontSize: 11 }}>
                  {Object.entries(s.detector_versions).map(([k, v]) => `${k.split("_")[0]}=${v}`).join(", ").slice(0, 60)}
                </td>
                <td>{s.is_auto ? <span className="muted">自动</span> : <span>手动</span>}</td>
                <td className="mono muted-2" style={{ fontSize: 11 }}>
                  {s.created_at.slice(0, 16).replace("T", " ")}
                </td>
                <td style={{ textAlign: "right" }}>
                  <button className="btn sm danger" onClick={() => del(s)}>删</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {createOpen && (
        <CreateModal
          onClose={() => setCreateOpen(false)}
          onSaved={() => { setCreateOpen(false); void mutate(); }}
        />
      )}
    </div>
  );
}

function CreateModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [name, setName] = React.useState(`snap-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-")}`);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  async function save() {
    setBusy(true); setErr(null);
    try {
      const res = await fetch("/api/admin/snapshots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), note: note.trim() || undefined }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.message ?? `HTTP ${res.status}`);
      onSaved();
    } catch (e) { setErr(e instanceof Error ? e.message : "失败"); setBusy(false); }
  }

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "oklch(0.20 0.02 260 / 0.32)", display: "grid", placeItems: "center", zIndex: 100, padding: "40px 20px" }}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: 460 }}>
        <div className="modal-head"><h3>新建配置快照</h3><button className="x" onClick={onClose}>✕</button></div>
        <div className="modal-body">
          {err && <div className="banner danger" style={{ marginBottom: 10 }}>{err}</div>}
          <div className="field">
            <label>快照名(unique)</label>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          </div>
          <div className="field">
            <label>备注(可选)</label>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3}
              style={{ padding: 10, border: "1px solid var(--line)", borderRadius: "var(--r)", background: "var(--panel)", fontSize: 12.5, color: "var(--ink)", outline: "none", resize: "vertical" }}
              placeholder="如:上线前 baseline / 字典 v2 之前的状态"
            />
          </div>
        </div>
        <div className="modal-foot">
          <span className="spacer" />
          <button className="btn" onClick={onClose} disabled={busy}>取消</button>
          <button className="btn primary" onClick={save} disabled={busy}>{busy ? "保存中…" : "保存快照"}</button>
        </div>
      </div>
    </div>
  );
}
