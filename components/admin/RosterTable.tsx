"use client";

/**
 * RosterTable —— /admin/roster (P5)
 * EmployeeRoster CRUD,支持单条新增 + 批量粘贴 (CSV)。
 */

import * as React from "react";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";

interface Row {
  id: string;
  department: string;
  name: string;
  is_active: boolean;
  created_at: string;
  user: { id: string; email: string | null; name: string; last_login_at: string | null } | null;
}

interface Resp {
  items: Row[];
}

export function RosterTable({ initial }: { initial: Row[] }) {
  const { data, mutate } = useSWR<Resp>("/api/admin/roster", swrFetcher, {
    fallbackData: { items: initial },
    revalidateOnFocus: false,
  });
  const items = data?.items ?? initial;

  const [addOpen, setAddOpen] = React.useState(false);
  const [batchOpen, setBatchOpen] = React.useState(false);

  const counts = React.useMemo(() => {
    let active = 0, registered = 0;
    items.forEach((r) => {
      if (r.is_active) active++;
      if (r.user) registered++;
    });
    return { total: items.length, active, registered };
  }, [items]);

  async function toggleActive(r: Row) {
    await fetch(`/api/admin/roster/${r.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !r.is_active }),
    });
    void mutate();
  }
  async function del(r: Row) {
    if (!confirm(r.user ? `${r.name} 已注册账号,删除会标记为停用(可恢复)` : `彻底删除 ${r.department} / ${r.name}?一旦删除无法恢复`)) return;
    await fetch(`/api/admin/roster/${r.id}`, { method: "DELETE" });
    void mutate();
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">员工花名册</h1>
          <p className="page-sub">
            注册前预录的"部门 + 姓名"白名单,售前注册时校验匹配。
            共 <b>{counts.total}</b> 条 · 在职 <b>{counts.active}</b> · 已注册账号 <b>{counts.registered}</b>
          </p>
        </div>
        <div className="flex gap8">
          <button type="button" className="btn" onClick={() => setBatchOpen(true)}>📋 批量粘贴</button>
          <button type="button" className="btn primary" onClick={() => setAddOpen(true)}>+ 新增</button>
        </div>
      </div>

      <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
        <table className="tbl">
          <thead>
            <tr>
              <th style={{ width: "30%" }}>部门</th>
              <th style={{ width: "12%" }}>姓名</th>
              <th style={{ width: "10%" }}>状态</th>
              <th style={{ width: "20%" }}>已注册账号</th>
              <th style={{ width: "16%" }}>最近登录</th>
              <th style={{ width: "12%", textAlign: "right" }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr><td colSpan={6} style={{ textAlign: "center", padding: "40px 20px", color: "var(--ink-3)" }}>
                花名册是空的 — 点 [+ 新增] 或 [批量粘贴]
              </td></tr>
            ) : (
              items.map((r) => (
                <tr key={r.id}>
                  <td>{r.department}</td>
                  <td><b>{r.name}</b></td>
                  <td>
                    <span style={{
                      padding: "1px 6px", fontSize: 11, borderRadius: "var(--r)",
                      color: r.is_active ? "var(--ok)" : "var(--ink-3)",
                      border: `1px solid ${r.is_active ? "var(--ok)" : "var(--ink-3)"}`,
                    }}>{r.is_active ? "在职" : "停用"}</span>
                  </td>
                  <td>{r.user ? <span className="muted-2" style={{ fontSize: 11.5 }}>{r.user.email ?? r.user.name}</span> : <span className="muted-2">未注册</span>}</td>
                  <td className="mono muted-2" style={{ fontSize: 11 }}>
                    {r.user?.last_login_at ? r.user.last_login_at.slice(0, 10) : "—"}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <button type="button" className="btn sm" onClick={() => toggleActive(r)}>
                      {r.is_active ? "停用" : "恢复"}
                    </button>
                    <button type="button" className="btn sm danger" style={{ marginLeft: 4 }} onClick={() => del(r)}>删除</button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {addOpen && <AddModal onClose={() => setAddOpen(false)} onSaved={() => { setAddOpen(false); void mutate(); }} />}
      {batchOpen && <BatchModal onClose={() => setBatchOpen(false)} onSaved={() => { setBatchOpen(false); void mutate(); }} />}
    </div>
  );
}

function AddModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [department, setDept] = React.useState("");
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  async function save() {
    if (!department.trim() || !name.trim()) { setErr("部门和姓名都必填"); return; }
    setBusy(true); setErr(null);
    try {
      const res = await fetch("/api/admin/roster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ department: department.trim(), name: name.trim() }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.message ?? `HTTP ${res.status}`);
      onSaved();
    } catch (e) { setErr(e instanceof Error ? e.message : "失败"); setBusy(false); }
  }
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "oklch(0.20 0.02 260 / 0.32)", display: "grid", placeItems: "center", zIndex: 100, padding: "40px 20px" }}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: 420 }}>
        <div className="modal-head"><h3>新增花名册</h3><button className="x" onClick={onClose}>✕</button></div>
        <div className="modal-body">
          {err && <div className="banner danger" style={{ marginBottom: 10 }}>{err}</div>}
          <div className="field"><label>部门(完整层级)</label>
            <input value={department} onChange={(e) => setDept(e.target.value)} placeholder="销售部-华东大区-华东技术" disabled={busy} />
          </div>
          <div className="field"><label>姓名</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="张三" disabled={busy} />
          </div>
        </div>
        <div className="modal-foot">
          <span className="spacer" />
          <button className="btn" onClick={onClose} disabled={busy}>取消</button>
          <button className="btn primary" onClick={save} disabled={busy}>{busy ? "保存中…" : "保存"}</button>
        </div>
      </div>
    </div>
  );
}

function BatchModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  async function save() {
    const rows = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
      const [department, name] = l.split(/[,\t]/).map((s) => s?.trim());
      return department && name ? { department, name } : null;
    }).filter((x): x is { department: string; name: string } => x !== null);
    if (rows.length === 0) { setErr("没有有效行(每行格式:部门,姓名)"); return; }
    setBusy(true); setErr(null);
    try {
      const res = await fetch("/api/admin/roster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.message ?? `HTTP ${res.status}`);
      onSaved();
    } catch (e) { setErr(e instanceof Error ? e.message : "失败"); setBusy(false); }
  }
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "oklch(0.20 0.02 260 / 0.32)", display: "grid", placeItems: "center", zIndex: 100, padding: "40px 20px" }}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: 540 }}>
        <div className="modal-head"><h3>批量粘贴(每行格式:部门,姓名)</h3><button className="x" onClick={onClose}>✕</button></div>
        <div className="modal-body">
          {err && <div className="banner danger" style={{ marginBottom: 10 }}>{err}</div>}
          <div className="field">
            <label>从 Excel / CSV 复制粘贴(用逗号或 Tab 分隔)</label>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={12}
              style={{ fontFamily: "var(--font-mono)", fontSize: 12, padding: 10, border: "1px solid var(--line)", borderRadius: "var(--r)", background: "var(--panel)", color: "var(--ink)", outline: "none", resize: "vertical" }}
              placeholder={"销售部-华东,张三\n销售部-华南,李四\n..."} disabled={busy}
            />
          </div>
        </div>
        <div className="modal-foot">
          <span className="spacer" />
          <button className="btn" onClick={onClose} disabled={busy}>取消</button>
          <button className="btn primary" onClick={save} disabled={busy}>{busy ? "导入中…" : "导入"}</button>
        </div>
      </div>
    </div>
  );
}
