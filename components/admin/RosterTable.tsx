"use client";

/**
 * RosterTable —— /admin/roster (P5)
 * EmployeeRoster CRUD,支持单条新增 + 批量粘贴 (CSV)。
 */

import * as React from "react";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";
import { useModalShortcuts } from "@/components/ui/useModalShortcuts";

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

const PAGE_SIZE = 20;

export function RosterTable({ initial }: { initial: Row[] }) {
  const { data, mutate } = useSWR<Resp>("/api/admin/roster", swrFetcher, {
    fallbackData: { items: initial },
    revalidateOnFocus: false,
  });
  const items = data?.items ?? initial;

  const [addOpen, setAddOpen] = React.useState(false);
  const [batchOpen, setBatchOpen] = React.useState(false);

  // ====== 筛选 / 搜索 / 分页 ======
  const [search, setSearch] = React.useState("");
  const [searchDebounced, setSearchDebounced] = React.useState("");
  const [deptFilter, setDeptFilter] = React.useState<string>("all");
  const [statusFilter, setStatusFilter] = React.useState<"all" | "active" | "disabled" | "registered" | "unregistered">("all");
  const [page, setPage] = React.useState(1);

  React.useEffect(() => {
    const t = setTimeout(() => setSearchDebounced(search.trim().toLowerCase()), 200);
    return () => clearTimeout(t);
  }, [search]);

  // 部门列表: 用完整部门字符串作为 distinct 选项 (业务上一条记录就是一个完整部门)
  const departments = React.useMemo(() => {
    const m = new Map<string, number>();
    items.forEach((r) => {
      m.set(r.department, (m.get(r.department) ?? 0) + 1);
    });
    return Array.from(m, ([name, count]) => ({ name, count })).sort((a, b) =>
      a.name.localeCompare(b.name, "zh-CN"),
    );
  }, [items]);

  const filtered = React.useMemo(() => {
    return items.filter((r) => {
      // 状态
      if (statusFilter === "active" && !r.is_active) return false;
      if (statusFilter === "disabled" && r.is_active) return false;
      if (statusFilter === "registered" && !r.user) return false;
      if (statusFilter === "unregistered" && r.user) return false;
      // 部门: 严格匹配完整部门字符串
      if (deptFilter !== "all" && r.department !== deptFilter) return false;
      // 搜索
      if (searchDebounced) {
        const blob = `${r.department} ${r.name} ${r.user?.email ?? ""}`.toLowerCase();
        if (!blob.includes(searchDebounced)) return false;
      }
      return true;
    });
  }, [items, statusFilter, deptFilter, searchDebounced]);

  React.useEffect(() => {
    setPage(1);
  }, [searchDebounced, deptFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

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
      {/* KPI strip */}
      <section style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14, marginBottom: 22 }}>
        {[
          { k: "总人数", v: String(counts.total), unit: "条", color: "var(--ink)" },
          { k: "在职", v: String(counts.active), unit: "个", color: "var(--sage)" },
          { k: "已注册账号", v: String(counts.registered), unit: "个", color: "var(--terra)" },
        ].map((kpi) => (
          <div key={kpi.k} className="at-card" style={{ padding: "18px 22px" }}>
            <div className="at-card-eyebrow">{kpi.k}</div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 48, fontWeight: 400, lineHeight: 1, letterSpacing: "-0.03em", color: kpi.color, marginTop: 6 }}>
              {kpi.v}
            </div>
            <div className="mono" style={{ fontSize: 11.5, color: "var(--ink-3)", marginTop: 4 }}>{kpi.unit}</div>
          </div>
        ))}
      </section>

      <div className="page-head">
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>ROSTER · 花名册</span>
          </div>
          <h1 className="at-h2" style={{ fontSize: 28 }}>
            注册前预录<em>白名单</em>
          </h1>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button type="button" className="at-btn" onClick={() => setBatchOpen(true)} style={{ padding: "8px 16px", fontSize: 13 }}>
            批量粘贴
          </button>
          <button type="button" className="at-btn at-btn-solid" onClick={() => setAddOpen(true)} style={{ padding: "8px 16px", fontSize: 13 }}>
            + 新增
          </button>
        </div>
      </div>

      {/* 搜索 + 部门下拉 + 状态筛选 */}
      <div style={{ display: "flex", gap: 10, marginBottom: 14, alignItems: "center", flexWrap: "wrap" }}>
        <input
          className="at-input"
          type="text"
          placeholder="搜索部门 / 姓名 / 邮箱…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ flex: "1 1 240px", minWidth: 200, fontSize: 13 }}
        />
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          style={{
            height: 44,
            padding: "0 28px 0 18px",
            border: "1px solid var(--line)",
            borderRadius: "999px",
            background: "oklch(1 0 0 / 0.6)",
            fontSize: 13,
            color: "var(--ink)",
            outline: "none",
            maxWidth: 320,
          }}
          title="按部门筛选"
        >
          <option value="all">全部部门 ({items.length})</option>
          {departments.map((d) => (
            <option key={d.name} value={d.name}>
              {d.name} ({d.count})
            </option>
          ))}
        </select>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {(
            [
              ["all", "全部"],
              ["active", "在职"],
              ["disabled", "停用"],
              ["registered", "已注册"],
              ["unregistered", "未注册"],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              className={`at-btn ${statusFilter === k ? "at-btn-active" : ""}`}
              onClick={() => setStatusFilter(k)}
              style={{ padding: "7px 13px", fontSize: 12 }}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="at-card" style={{ padding: 0, overflow: "hidden" }}>
        <table className="at-tbl tbl">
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
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={6} style={{ textAlign: "center", padding: "40px 20px", color: "var(--ink-3)" }}>
                没有符合筛选条件的记录
              </td></tr>
            ) : (
              pageItems.map((r) => (
                <tr key={r.id}>
                  <td>{r.department}</td>
                  <td><b style={{ fontFamily: "var(--font-display)", fontSize: 15 }}>{r.name}</b></td>
                  <td>
                    <span className={`at-tag ${r.is_active ? "at-tag-ok" : "at-tag-q"}`}>
                      {r.is_active ? "在职" : "停用"}
                    </span>
                  </td>
                  <td>{r.user
                    ? <span className="mono" style={{ fontSize: 11.5, color: "var(--ink-2)" }}>{r.user.email ?? r.user.name}</span>
                    : <span className="mono" style={{ fontSize: 11.5, color: "var(--ink-3)" }}>未注册</span>}
                  </td>
                  <td className="mono" style={{ fontSize: 11, color: "var(--ink-3)" }}>
                    {r.user?.last_login_at ? r.user.last_login_at.slice(0, 10) : "—"}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <button type="button" className="at-btn" style={{ padding: "5px 12px", fontSize: 12, marginRight: 4 }} onClick={() => toggleActive(r)}>
                      {r.is_active ? "停用" : "恢复"}
                    </button>
                    <button
                      type="button"
                      className="at-btn"
                      style={{ padding: "5px 12px", fontSize: 12 }}
                      onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.color = "var(--terra)"; (e.currentTarget as HTMLButtonElement).style.borderColor = "var(--terra-soft)"; }}
                      onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.color = ""; (e.currentTarget as HTMLButtonElement).style.borderColor = ""; }}
                      onClick={() => del(r)}
                    >
                      删除
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {filtered.length > 0 && (
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            padding: "10px 16px", borderTop: "1px solid var(--line)",
            fontSize: 12, color: "var(--ink-3)",
          }}>
            <span className="mono">
              {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} / <b className="tnum" style={{ color: "var(--ink-2)" }}>{filtered.length}</b> 条
              {filtered.length !== items.length && (
                <span style={{ marginLeft: 6, color: "var(--ink-4)" }}>(筛选自 {items.length} 条)</span>
              )}
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <button
                type="button"
                className="at-btn"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                style={{ padding: "4px 12px", fontSize: 12, opacity: safePage <= 1 ? 0.4 : 1 }}
              >
                ‹
              </button>
              <span className="mono" style={{ padding: "0 6px", fontSize: 11 }}>
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                className="at-btn"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                style={{ padding: "4px 12px", fontSize: 12, opacity: safePage >= totalPages ? 0.4 : 1 }}
              >
                ›
              </button>
            </span>
          </div>
        )}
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
  const containerRef = useModalShortcuts<HTMLDivElement>({ open: true, onClose });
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
      <div ref={containerRef} className="at-card modal" onClick={(e) => e.stopPropagation()} style={{ width: 420, padding: 0 }}>
        <div className="modal-head" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 22px", borderBottom: "1px solid var(--line)" }}>
          <h3 style={{ margin: 0, fontFamily: "var(--font-display)", fontWeight: 400, fontSize: 20 }}>新增花名册</h3>
          <button className="at-btn" onClick={onClose} style={{ padding: "6px 10px", fontSize: 12 }}>✕</button>
        </div>
        <div className="modal-body" style={{ padding: "18px 22px" }}>
          {err && <div className="banner danger" style={{ marginBottom: 10 }}>{err}</div>}
          <div className="field"><label style={{ display: "block", fontSize: 11.5, color: "var(--ink-3)", marginBottom: 6 }}>部门(完整层级)</label>
            <input className="at-input" value={department} onChange={(e) => setDept(e.target.value)} placeholder="销售部-华东大区-华东技术" disabled={busy} style={{ width: "100%", borderRadius: "var(--r)" }} />
          </div>
          <div className="field" style={{ marginTop: 12 }}><label style={{ display: "block", fontSize: 11.5, color: "var(--ink-3)", marginBottom: 6 }}>姓名</label>
            <input className="at-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="张三" disabled={busy} style={{ width: "100%", borderRadius: "var(--r)" }} />
          </div>
        </div>
        <div className="modal-foot" style={{ display: "flex", justifyContent: "flex-end", gap: 8, padding: "12px 22px", borderTop: "1px solid var(--line)" }}>
          <button className="at-btn" onClick={onClose} disabled={busy} style={{ padding: "8px 16px", fontSize: 13 }}>取消</button>
          <button className="at-btn at-btn-solid" onClick={save} disabled={busy} style={{ padding: "8px 16px", fontSize: 13 }}>{busy ? "保存中…" : "保存"}</button>
        </div>
      </div>
    </div>
  );
}

function BatchModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const containerRef = useModalShortcuts<HTMLDivElement>({ open: true, onClose });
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
      <div ref={containerRef} className="at-card modal" onClick={(e) => e.stopPropagation()} style={{ width: 540, padding: 0 }}>
        <div className="modal-head" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 22px", borderBottom: "1px solid var(--line)" }}>
          <h3 style={{ margin: 0, fontFamily: "var(--font-display)", fontWeight: 400, fontSize: 20 }}>批量粘贴(每行格式:部门,姓名)</h3>
          <button className="at-btn" onClick={onClose} style={{ padding: "6px 10px", fontSize: 12 }}>✕</button>
        </div>
        <div className="modal-body" style={{ padding: "18px 22px" }}>
          {err && <div className="banner danger" style={{ marginBottom: 10 }}>{err}</div>}
          <div className="field">
            <label style={{ display: "block", fontSize: 11.5, color: "var(--ink-3)", marginBottom: 6 }}>从 Excel / CSV 复制粘贴(用逗号或 Tab 分隔)</label>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={12}
              style={{ width: "100%", fontFamily: "var(--font-mono)", fontSize: 12, padding: 10, border: "1px solid var(--line)", borderRadius: "var(--r)", background: "var(--panel)", color: "var(--ink)", outline: "none", resize: "vertical" }}
              placeholder={"销售部-华东,张三\n销售部-华南,李四\n..."} disabled={busy}
            />
          </div>
        </div>
        <div className="modal-foot" style={{ display: "flex", justifyContent: "flex-end", gap: 8, padding: "12px 22px", borderTop: "1px solid var(--line)" }}>
          <button className="at-btn" onClick={onClose} disabled={busy} style={{ padding: "8px 16px", fontSize: 13 }}>取消</button>
          <button className="at-btn at-btn-solid" onClick={save} disabled={busy} style={{ padding: "8px 16px", fontSize: 13 }}>{busy ? "导入中…" : "导入"}</button>
        </div>
      </div>
    </div>
  );
}
