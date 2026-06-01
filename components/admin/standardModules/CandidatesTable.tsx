"use client";

import type { CandidateRow, PatternStatus } from "./standardModulesTypes";
import { STATUS_LABEL, STATUS_TAG_CLASS } from "./standardModulesModel";

// ========================================================= Candidates ===

export function CandidatesTable({
  rows,
  onView,
  onPromote,
  onReject,
  onRestore,
}: {
  rows: CandidateRow[];
  onView: (id: string) => void;
  onPromote: (id: string) => void;
  onReject: (id: string) => void;
  onRestore: (id: string) => void;
}) {
  return (
    <div className="at-card" style={{ padding: 0, overflow: "hidden" }}>
      <table className="at-tbl tbl">
        <thead>
          <tr>
            <th style={{ width: "32%" }}>候选模式</th>
            <th style={{ width: "10%", textAlign: "right" }} title="出现频次 / 199 份样本">出现频次</th>
            <th style={{ width: "26%" }}>行业分布</th>
            <th style={{ width: "8%" }}>状态</th>
            <th style={{ width: "8%", textAlign: "right" }}>来源数</th>
            <th style={{ width: "16%", textAlign: "right" }}>操作</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={6} style={{ textAlign: "center", padding: "40px 20px", color: "var(--ink-3)" }}>
                还没有候选模式 — 跑 <code className="mono">scripts/importPatternCandidates.ts</code> 导入种子数据
              </td>
            </tr>
          ) : (
            rows.map((c) => (
              <tr key={c.id}>
                <td>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => onView(c.id)}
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
                    {c.name}
                  </button>
                  <div className="mono" style={{ fontSize: 10.5, marginTop: 2, color: "var(--ink-3)" }}>
                    {c.topic}
                  </div>
                </td>
                <td className="mono" style={{ textAlign: "right", fontWeight: 600 }}>
                  {c.reuse_count}
                  <span style={{ fontWeight: 400, fontSize: 10.5, color: "var(--ink-3)" }}>{" / 199"}</span>
                </td>
                <td style={{ fontSize: 11.5, color: "var(--ink-2)" }}>
                  {c.industries && c.industries.length > 0
                    ? c.industries.slice(0, 4).join(" · ")
                    : <span style={{ color: "var(--ink-4)" }}>—</span>}
                  {c.industries && c.industries.length > 4 && (
                    <span style={{ color: "var(--ink-3)" }}> +{c.industries.length - 4}</span>
                  )}
                </td>
                <td>
                  <StatusChip status={c.status} />
                </td>
                <td className="mono" style={{ textAlign: "right", fontSize: 11.5, color: "var(--ink-3)" }}>
                  {c.source_files_count}
                </td>
                <td style={{ textAlign: "right" }}>
                  {c.status === "pending" ? (
                    <>
                      <button
                        type="button"
                        className="at-btn at-btn-solid"
                        onClick={() => onPromote(c.id)}
                        style={{ padding: "5px 12px", fontSize: 12, marginRight: 6 }}
                        title="晋升为标准模块"
                      >
                        晋升为标准
                      </button>
                      <button
                        type="button"
                        className="at-btn"
                        onClick={() => onReject(c.id)}
                        style={{ padding: "5px 12px", fontSize: 12 }}
                      >
                        拒绝
                      </button>
                    </>
                  ) : c.status === "rejected" ? (
                    <button
                      type="button"
                      className="at-btn"
                      onClick={() => onRestore(c.id)}
                      title="恢复为待审核"
                      style={{ padding: "5px 12px", fontSize: 12 }}
                    >
                      恢复
                    </button>
                  ) : (
                    <span className="mono" style={{ fontSize: 11, color: "var(--ink-3)" }}>已晋升</span>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

function StatusChip({ status }: { status: PatternStatus }) {
  return (
    <span className={`at-tag ${STATUS_TAG_CLASS[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}
