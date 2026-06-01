import * as React from "react";
import {
  buildDefaultSnapshotName,
  buildSnapshotCreatePayload,
  getSnapshotErrorMessage,
} from "./snapshotsPanelModel";

interface SnapshotCreateModalProps {
  onClose: () => void;
  onSaved: () => void;
}

export function SnapshotCreateModal({ onClose, onSaved }: SnapshotCreateModalProps) {
  const [name, setName] = React.useState(buildDefaultSnapshotName);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/admin/snapshots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildSnapshotCreatePayload(name, note)),
      });
      const result = (await res.json()) as { message?: string };
      if (!res.ok) throw new Error(result.message ?? `HTTP ${res.status}`);
      onSaved();
    } catch (error) {
      setErr(getSnapshotErrorMessage(error));
      setBusy(false);
    }
  }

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
      <div className="modal at-card" onClick={(event) => event.stopPropagation()} style={{ width: 460 }}>
        <div className="modal-head">
          <h3>新建配置快照</h3>
          <button className="x" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          {err && (
            <div
              className="banner warn"
              style={{
                marginBottom: 10,
                background: "var(--terra-soft)",
                borderRadius: "var(--r)",
                padding: "8px 12px",
                color: "var(--terra)",
                fontSize: 12.5,
              }}
            >
              {err}
            </div>
          )}
          <div className="field">
            <label>快照名称(不能重复)</label>
            <input
              className="at-input"
              style={{ width: "100%", boxSizing: "border-box" }}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
            />
          </div>
          <div className="field">
            <label>备注(可选)</label>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "10px 18px",
                border: "1px solid var(--line)",
                borderRadius: "var(--r-md)",
                background: "oklch(1 0 0 / 0.6)",
                fontSize: 13,
                color: "var(--ink)",
                outline: "none",
                resize: "vertical",
              }}
              placeholder="如:上线前的基线 / 调整规则之前的状态"
            />
          </div>
        </div>
        <div className="modal-foot">
          <span className="spacer" />
          <button className="at-btn btn" onClick={onClose} disabled={busy}>取消</button>
          <button className="at-btn at-btn-solid btn primary" onClick={save} disabled={busy}>
            {busy ? "保存中…" : "保存快照"}
          </button>
        </div>
      </div>
    </div>
  );
}
