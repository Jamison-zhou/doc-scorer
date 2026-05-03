"use client";

/**
 * DictionariesEditor —— P-5 字典维护 (Client, P4 Phase 3 只读浏览版)
 *
 * 设计语汇:.dict-shell + .dict-tabs + .dict-body + .json-edit + .hist
 * 当前版本:只读 — JSON 显示成 syntax-highlighted code block,保存按钮 disabled。
 * 完整 CRUD 留给 plan Task 20 (写 admin/dictionaries API + invalidate cache)。
 *
 * 历史抽屉:从 DictionaryHistory 表读真数据,空则显示空态。
 */

import * as React from "react";

export interface DictTab {
  id: string;
  detector_id: string;
  name: string;
  desc: string;
  version: string;
  n: number;
  updated_by: string;
  updated_at: string | null;
  content: unknown;
  source: "db" | "code";
}

export interface HistoryEntry {
  version: string;
  changed_by: string;
  changed_at: string;
  diff_summary: Record<string, unknown> | null;
}

const Ico = ({ d, size = 14 }: { d: string; size?: number }) => (
  <svg
    className="icn"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    dangerouslySetInnerHTML={{ __html: d }}
  />
);
const I = {
  history: <Ico d='<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>' />,
  save: <Ico d='<path d="M5 4h11l4 4v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M8 4v5h7V4"/>' />,
  reset: <Ico d='<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>' />,
  upload: <Ico d='<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 20h14"/>' />,
};

interface Props {
  tabs: DictTab[];
  initialActive: string;
  history: HistoryEntry[];
}

export function DictionariesEditor({ tabs, initialActive, history }: Props) {
  const [active, setActive] = React.useState(initialActive);
  const cur = tabs.find((t) => t.id === active) ?? tabs[0];

  if (!cur) {
    return (
      <div className="page">
        <div className="page-head"><h1 className="page-title">字典维护</h1></div>
        <div style={{ padding: 32, textAlign: "center", color: "var(--ink-3)" }}>无可用字典定义。</div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">字典维护</h1>
          <p className="page-sub">检测器引用的规则数据 · 改动会立即影响下一次运行(只读浏览,完整 CRUD 在 plan Task 20)</p>
        </div>
        <div className="flex gap8">
          <button className="btn" type="button" disabled>{I.history} 历史版本</button>
          <button className="btn" type="button" disabled>{I.upload} 导入 JSON</button>
          <button className="btn primary" type="button" disabled>{I.save} 保存</button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 16, alignItems: "flex-start" }}>
        <div className="dict-shell">
          {/* tabs */}
          <div className="dict-tabs">
            <div
              style={{
                fontSize: 10.5,
                color: "var(--ink-3)",
                textTransform: "uppercase",
                letterSpacing: "0.04em",
                padding: "6px 10px 8px",
                fontWeight: 600,
              }}
            >
              检测器
            </div>
            {tabs.map((t) => (
              <div
                key={t.id}
                className={`dict-tab ${active === t.id ? "on" : ""}`}
                onClick={() => setActive(t.id)}
              >
                <span className="id">{t.id}</span>
                <span style={{ flex: 1 }}>{t.name}</span>
                <span className="n">{t.n.toLocaleString()}</span>
              </div>
            ))}
            <div style={{ borderTop: "1px solid var(--line)", margin: "10px 0 8px" }} />
            <div className="dict-tab" style={{ color: "var(--ink-4)", cursor: "not-allowed" }}>
              <span style={{ flex: 1, fontSize: 12 }}>+ 新建检测器字典</span>
            </div>
          </div>

          {/* body */}
          <div className="dict-body">
            <div className="dict-head">
              <span className="title">{cur.id} · {cur.name}</span>
              <span className="ver">{cur.version}</span>
              <span className="meta">
                {cur.n.toLocaleString()} 条 ·{" "}
                {cur.source === "code" ? (
                  <span style={{ color: "var(--ink-4)" }}>来源 code-default(未持久化)</span>
                ) : (
                  <>
                    上次更新 {fmt(cur.updated_at)} · by {cur.updated_by}
                  </>
                )}
              </span>
            </div>

            <div className="json-edit">
              <div className="gutter">
                {Array.from({ length: 18 }, (_, i) => (
                  <div key={i}>{i + 1}</div>
                ))}
              </div>
              <pre
                className="code"
                style={{
                  margin: 0,
                  padding: "10px 14px",
                  font: "12px/1.65 var(--font-mono)",
                  color: "var(--ink)",
                  whiteSpace: "pre",
                  overflow: "auto",
                  maxHeight: 480,
                }}
              >
                {prettyJson(cur.content)}
              </pre>
              <div className="schema">
                <h6>关于</h6>
                <div style={{ fontFamily: "var(--font-sans)", fontSize: 11.5, color: "var(--ink-2)", lineHeight: 1.65 }}>
                  {cur.desc}
                </div>

                <h6 style={{ marginTop: 14 }}>当前来源</h6>
                <div style={{ fontFamily: "var(--font-sans)", fontSize: 11.5, color: "var(--ink-2)", lineHeight: 1.65 }}>
                  {cur.source === "db"
                    ? "Prisma · Dictionary 表"
                    : "lib/domain/detectors/defaults.ts(代码 hardcoded fallback)"}
                </div>

                <h6 style={{ marginTop: 14 }}>检测器 ID</h6>
                <div className="mono" style={{ fontSize: 11, color: "var(--ink-3)" }}>{cur.detector_id}</div>
              </div>
            </div>

            <div className="dict-foot">
              <span className="diff">
                {cur.source === "code" ? (
                  <span style={{ color: "var(--warn)" }}>
                    🚧 未在 db 持久化(完整编辑接口由 plan Task 20 实现)
                  </span>
                ) : (
                  <>
                    <span>当前版本 <b>{cur.version}</b></span>
                    <span>·</span>
                    <span>{cur.n.toLocaleString()} 条</span>
                  </>
                )}
              </span>
              <span className="spacer" />
              <button className="btn ghost sm" type="button" disabled>
                {I.reset} 恢复代码默认值
              </button>
              <button className="btn ghost sm" type="button" disabled>取消</button>
              <button className="btn primary sm" type="button" disabled>
                {I.save} 保存
              </button>
            </div>
          </div>
        </div>

        {/* history */}
        <div className="hist">
          <div className="head">
            <h4>历史版本</h4>
            <span className="right">
              {cur.id} · {history.length} 个
            </span>
          </div>
          {history.length === 0 ? (
            <div style={{ padding: "20px 14px", textAlign: "center", color: "var(--ink-3)", fontSize: 12 }}>
              {cur.source === "code" ? (
                <>该字典尚未持久化到 db,无历史。</>
              ) : (
                <>暂无历史版本记录。</>
              )}
            </div>
          ) : (
            history.map((h, i) => (
              <div className={`hist-row ${i === 0 ? "cur" : ""}`} key={h.version}>
                <div className="v">
                  {h.version}
                  {i === 0 && <span className="tag">current</span>}
                </div>
                <div className="by">
                  <span className="who">{h.changed_by}</span>
                  <span className="ts">{fmt(h.changed_at)}</span>
                </div>
                {h.diff_summary && (
                  <div className="summary">
                    <span style={{ color: "var(--ink-3)" }}>diff:</span>{" "}
                    <span className="mono" style={{ fontSize: 10.5 }}>
                      {Object.entries(h.diff_summary).slice(0, 3).map(([k, v]) => `${k}=${String(v).slice(0, 20)}`).join(" · ")}
                    </span>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <div className="muted" style={{ fontSize: 11.5, marginTop: 14, lineHeight: 1.7 }}>
        · 当前为只读浏览。完整编辑(JSON 编辑器 + diff + 保存版本 + 触发 cache invalidate)由 plan Task 20 实现。<br />
        · D1 / D3 不暴露字典(纯 LLM 驱动)。<br />
        · 代码默认值在 <span className="mono">lib/domain/detectors/defaults.ts</span>。
      </div>
    </div>
  );
}

function prettyJson(v: unknown): string {
  try {
    return JSON.stringify(v, null, 2);
  } catch {
    return String(v);
  }
}

function fmt(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
