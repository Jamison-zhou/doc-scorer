"use client";

import * as React from "react";
import type { EditFields } from "./caseDetailTypes";

export function CaseEditModal({
  data,
  caseId,
  onClose,
  onSaved,
}: {
  data: EditFields;
  caseId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = React.useState(data.title);
  const [client, setClient] = React.useState(data.client_name);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [onClose, busy]);

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/admin/cases/${caseId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          client_name: client.trim(),
        }),
      });
      const j = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) throw new Error(j.message ?? j.error ?? `HTTP ${res.status}`);
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "保存失败");
      setBusy(false);
    }
  }

  return (
    <div
      onClick={() => !busy && onClose()}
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
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: 460 }}>
        <div className="modal-head">
          <h3>编辑案例信息</h3>
          <button type="button" className="x" onClick={onClose} disabled={busy}>✕</button>
        </div>
        <div className="modal-body">
          {err && <div className="banner danger" style={{ marginBottom: 12 }}>{err}</div>}
          <div className="field">
            <label>标题 *</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} disabled={busy} />
          </div>
          <div className="field">
            <label>客户</label>
            <input value={client} onChange={(e) => setClient(e.target.value)} maxLength={120} disabled={busy} />
          </div>
        </div>
        <div className="modal-foot">
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose} disabled={busy}>取消</button>
          <button type="button" className="btn primary" onClick={save} disabled={busy}>
            {busy ? "保存中…" : "保存"}
          </button>
        </div>
      </div>
    </div>
  );
}
