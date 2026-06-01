"use client";

import * as React from "react";
import type { ModuleRow, ModuleSortKey, SortDir } from "./standardModulesTypes";
import { isLowUsage, relativeTime, sortModules } from "./standardModulesModel";

// ============================================================ Modules ===

export function ModulesTable({
  rows,
  onView,
  onToggleActive,
}: {
  rows: ModuleRow[];
  onView: (id: string) => void;
  onToggleActive: (id: string, next: boolean) => void;
}) {
  const [sortKey, setSortKey] = React.useState<ModuleSortKey>("usage_count");
  const [sortDir, setSortDir] = React.useState<SortDir>("desc");

  function toggleSort(key: ModuleSortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  }

  const sorted = sortModules(rows, sortKey, sortDir);

  function SortHead({ label, k }: { label: string; k: ModuleSortKey }) {
    const active = sortKey === k;
    return (
      <button
        type="button"
        onClick={() => toggleSort(k)}
        style={{
          background: "none",
          border: "none",
          cursor: "pointer",
          fontWeight: active ? 700 : 500,
          color: active ? "var(--accent-strong)" : "inherit",
          padding: 0,
          fontSize: "inherit",
        }}
      >
        {label} {active ? (sortDir === "desc" ? "↓" : "↑") : ""}
      </button>
    );
  }

  return (
    <div className="at-card" style={{ padding: 0, overflow: "hidden" }}>
      <table className="at-tbl tbl">
        <thead>
          <tr>
            <th style={{ width: "26%" }}>名称</th>
            <th style={{ width: "6%" }}>版本</th>
            <th style={{ width: "22%" }}>描述</th>
            <th style={{ width: "10%", textAlign: "right" }}>
              <SortHead label="使用次数" k="usage_count" />
            </th>
            <th style={{ width: "10%" }}>最后使用</th>
            <th style={{ width: "8%" }}>负责人</th>
            <th style={{ width: "8%" }}>
              <SortHead label="晋升时间" k="promoted_at" />
            </th>
            <th style={{ width: "10%", textAlign: "right" }}>操作</th>
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 ? (
            <tr>
              <td colSpan={8} style={{ textAlign: "center", padding: "40px 20px", color: "var(--ink-3)" }}>
                还没有已发布的标准模块 — 切到「待审核候选模式」选一条 [审批] 即可
              </td>
            </tr>
          ) : (
            sorted.map((m) => {
              const lowUse = isLowUsage(m);
              return (
              <tr
                key={m.id}
                style={lowUse ? { background: "oklch(0.97 0.03 25 / 0.6)" } : undefined}
                title={lowUse ? "低使用候选审查：使用次数 < 3 且 6 个月以上未引用" : undefined}
              >
                <td>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => onView(m.id)}
                    style={{
                      color: "var(--ink)",
                      fontWeight: 500,
                      background: "none",
                      border: 0,
                      padding: 0,
                      cursor: "pointer",
                      textAlign: "left",
                      textDecoration: "underline",
                      textUnderlineOffset: 2,
                      textDecorationColor: "var(--line-2)",
                    }}
                  >
                    {m.name}
                  </button>
                  {!m.is_active && (
                    <span className="at-tag at-tag-q" style={{ marginLeft: 8, fontSize: 10, padding: "1px 6px" }}>
                      已下线
                    </span>
                  )}
                  {lowUse && (
                    <span className="at-tag at-tag-high" style={{ marginLeft: 6, fontSize: 10, padding: "1px 6px" }} title="低使用候选审查">
                      低使用
                    </span>
                  )}
                </td>
                <td className="mono" style={{ fontSize: 11.5, color: "var(--ink-3)" }}>{m.version}</td>
                <td style={{ fontSize: 12, color: "var(--ink-2)" }}>{m.description}</td>
                <td
                  className="mono"
                  style={{
                    textAlign: "right",
                    fontWeight: 600,
                    color: m.usage_count === 0 ? "var(--ink-4)" : m.usage_count < 3 ? "var(--high)" : "var(--ok)",
                  }}
                >
                  {m.usage_count}
                </td>
                <td style={{ fontSize: 11.5, color: "var(--ink-2)" }}>
                  {m.last_used_at
                    ? relativeTime(m.last_used_at)
                    : <span style={{ color: "var(--ink-4)" }}>—</span>}
                </td>
                <td style={{ fontSize: 11.5, color: "var(--ink-2)" }}>
                  {m.owner_name ?? <span style={{ color: "var(--ink-4)" }}>—</span>}
                </td>
                <td className="mono" style={{ fontSize: 11.5, color: "var(--ink-3)" }}>{m.promoted_at.slice(0, 10)}</td>
                <td style={{ textAlign: "right" }}>
                  <button
                    type="button"
                    className="at-btn"
                    onClick={() => onView(m.id)}
                    style={{ padding: "5px 12px", fontSize: 12, marginRight: 6 }}
                    title="查看完整文档"
                  >
                    查看
                  </button>
                  <button
                    type="button"
                    className="at-btn"
                    onClick={() => onToggleActive(m.id, !m.is_active)}
                    style={{ padding: "5px 12px", fontSize: 12 }}
                  >
                    {m.is_active ? "下线" : "上架"}
                  </button>
                </td>
              </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
