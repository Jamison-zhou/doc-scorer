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
    if (!confirm(`彻底删除快照「${s.name}」?一旦删除无法恢复。`)) return;
    await fetch(`/api/admin/snapshots/${s.id}`, { method: "DELETE" });
    void mutate();
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>STUDIO · 配置快照</span>
          </div>
          <h1 className="page-title at-h2" style={{ fontFamily: "var(--font-display)", marginTop: 4 }}>配置快照</h1>
          <p className="page-sub" style={{ color: "var(--ink-3)", fontFamily: "var(--font-mono)", fontSize: 11.5 }}>
            冻结当前生效的 AI 配置 + 各检测项版本号,共 <b style={{ color: "var(--terra)" }}>{items.length}</b> 条
          </p>
        </div>
        <button type="button" className="at-btn btn primary" onClick={() => setCreateOpen(true)}>
          + 新建快照
        </button>
      </div>

      {/* Atelier timeline / spotlight style */}
      {items.length === 0 ? (
        <div className="at-card" style={{ textAlign: "center", padding: "40px 20px", color: "var(--ink-3)", fontFamily: "var(--font-mono)", fontSize: 12 }}>
          还没有快照 — 点 [+ 新建快照] 冻结当前配置
        </div>
      ) : (
        <div style={{ position: "relative" }}>
          {/* timeline vertical line */}
          <div style={{ position: "absolute", left: 22, top: 0, bottom: 0, width: 1, background: "linear-gradient(180deg, var(--terra) 0%, var(--line) 100%)" }} />
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {items.map((s, i) => (
              <div key={s.id} style={{ display: "flex", gap: 20, alignItems: "flex-start" }}>
                {/* timeline dot */}
                <div style={{
                  width: 44, height: 44, borderRadius: 999, flexShrink: 0,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  background: i === 0 ? "var(--terra-soft)" : "oklch(1 0 0 / 0.8)",
                  border: `1px solid ${i === 0 ? "oklch(0.85 0.08 35)" : "var(--line)"}`,
                  zIndex: 1, position: "relative",
                }}>
                  <span style={{ fontFamily: "var(--font-display)", fontSize: 16, fontStyle: "italic", color: i === 0 ? "var(--terra)" : "var(--ink-3)" }}>
                    {s.is_auto ? "A" : "M"}
                  </span>
                </div>
                {/* card */}
                <div className="at-card" style={{ flex: 1, padding: "14px 18px", display: "flex", alignItems: "flex-start", gap: 16 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                      <span style={{ fontFamily: "var(--font-display)", fontSize: 17, fontWeight: 400, color: "var(--ink)" }}>{s.name}</span>
                      {s.is_auto ? (
                        <span className="at-tag at-tag-q" style={{ fontSize: 10 }}>自动</span>
                      ) : (
                        <span className="at-tag at-tag-ok" style={{ fontSize: 10 }}>手动</span>
                      )}
                    </div>
                    {s.note && <div style={{ fontSize: 12.5, color: "var(--ink-2)", marginBottom: 6 }}>{s.note}</div>}
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, color: "var(--ink-3)", lineHeight: 1.5 }}>
                      {Object.entries(s.detector_versions).map(([k, v]) => `${k.split("_")[0]}=${v}`).join("  ·  ").slice(0, 80)}
                    </div>
                  </div>
                  <div style={{ flexShrink: 0, textAlign: "right" }}>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-3)", marginBottom: 10 }}>
                      {s.created_at.slice(0, 16).replace("T", " ")}
                    </div>
                    <button className="at-btn btn" style={{ fontSize: 12, padding: "6px 14px", color: "var(--terra)", borderColor: "oklch(0.85 0.08 35)" }} onClick={() => del(s)}>删除</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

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
      <div className="modal at-card" onClick={(e) => e.stopPropagation()} style={{ width: 460 }}>
        <div className="modal-head"><h3>新建配置快照</h3><button className="x" onClick={onClose}>✕</button></div>
        <div className="modal-body">
          {err && <div className="banner warn" style={{ marginBottom: 10, background: "var(--terra-soft)", borderRadius: "var(--r)", padding: "8px 12px", color: "var(--terra)", fontSize: 12.5 }}>{err}</div>}
          <div className="field">
            <label>快照名称(不能重复)</label>
            <input className="at-input" style={{ width: "100%", boxSizing: "border-box" }} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          </div>
          <div className="field">
            <label>备注(可选)</label>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3}
              style={{ width: "100%", boxSizing: "border-box", padding: "10px 18px", border: "1px solid var(--line)", borderRadius: "var(--r-md)", background: "oklch(1 0 0 / 0.6)", fontSize: 13, color: "var(--ink)", outline: "none", resize: "vertical" }}
              placeholder="如:上线前的基线 / 调整规则之前的状态"
            />
          </div>
        </div>
        <div className="modal-foot">
          <span className="spacer" />
          <button className="at-btn btn" onClick={onClose} disabled={busy}>取消</button>
          <button className="at-btn at-btn-solid btn primary" onClick={save} disabled={busy}>{busy ? "保存中…" : "保存快照"}</button>
        </div>
      </div>
    </div>
  );
}
