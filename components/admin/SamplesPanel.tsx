"use client";

/**
 * SamplesPanel —— /admin/samples 列表 + 跑回归占位 (Client)
 *
 * 设计 (沿用 design.css 现成 token):
 *   - page-head + 副标题 + [跑回归 disabled] [+ 添加样本 disabled]
 *   - 4 KPI 卡:总样本 / 期望 issue 数 / 上次回归(占位) / 通过率(占位)
 *   - filter-bar (category chip) + table 5 列
 *   - footnote 解释 RegressionRun 待实施
 */

import * as React from "react";

export interface SampleRow {
  id: string;
  name: string;
  category: string;
  storage_path: string;
  expected_issues_count: number;
  uploaded_by: string;
  uploaded_at: string;
}

interface Props {
  rows: SampleRow[];
  categories: Array<{ name: string; count: number }>;
}

const Ico = ({ d }: { d: string }) => (
  <svg className="icn" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: d }} />
);
const I = {
  refresh: <Ico d='<path d="M4 12a8 8 0 0 1 13.7-5.6L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15"/><path d="M4 20v-5h5"/>' />,
  plus: <Ico d='<path d="M12 5v14M5 12h14"/>' />,
};

export function SamplesPanel({ rows, categories }: Props) {
  const [cat, setCat] = React.useState<"all" | string>("all");
  const filtered = cat === "all" ? rows : rows.filter((r) => r.category === cat);
  const totalExpected = rows.reduce((s, r) => s + r.expected_issues_count, 0);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">样本与回归</h1>
          <p className="page-sub">
            ground-truth 样本库 · 周期性回归对比 · expected_issues 标注变更后跑回归看 detector 是否退化
          </p>
        </div>
        <div className="flex gap8">
          <button className="btn" type="button" disabled title="待 RegressionRun 表实施">
            {I.refresh} 跑回归
          </button>
          <button className="btn primary" type="button" disabled title="待 Sample 上传 API 实施">
            {I.plus} 添加样本
          </button>
        </div>
      </div>

      <div className="metrics-row" style={{ marginBottom: 16 }}>
        <div className="metric">
          <div className="lbl">样本总数</div>
          <div className="v">{rows.length}</div>
          <div className="sub">{categories.length} 个 category</div>
        </div>
        <div className="metric">
          <div className="lbl">期望 issue 总数</div>
          <div className="v">{totalExpected}</div>
          <div className="sub">expected_issues 总和</div>
        </div>
        <div className="metric">
          <div className="lbl">上次回归</div>
          <div className="v">—</div>
          <div className="sub">待 RegressionRun 接入</div>
        </div>
        <div className="metric">
          <div className="lbl">通过率</div>
          <div className="v">—<small>%</small></div>
          <div className="sub">待 RegressionRun 接入</div>
        </div>
      </div>

      <div className="filter-bar">
        <span className="muted" style={{ fontSize: 11.5 }}>分类</span>
        <div className="chip-row">
          <button type="button" className={`chip ${cat === "all" ? "on" : ""}`} onClick={() => setCat("all")}>
            全部<span className="n tnum">{rows.length}</span>
          </button>
          {categories.map((c) => (
            <button
              key={c.name}
              type="button"
              className={`chip ${cat === c.name ? "on" : ""}`}
              onClick={() => setCat(c.name)}
            >
              {c.name}<span className="n tnum">{c.count}</span>
            </button>
          ))}
        </div>
        <span className="spacer" />
        <span className="muted" style={{ fontSize: 11.5 }}>{filtered.length} / {rows.length}</span>
      </div>

      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th style={{ width: "30%" }}>样本名</th>
              <th style={{ width: "16%" }}>分类</th>
              <th style={{ width: "12%" }}>期望 issue</th>
              <th style={{ width: "16%" }}>上传者</th>
              <th style={{ width: "16%" }} className="sortable sorted">上传时间<span className="s">↓</span></th>
              <th style={{ width: "10%", textAlign: "right" }}> </th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} style={{ textAlign: "center", color: "var(--ink-3)", padding: "32px 8px" }}>
                  {rows.length === 0
                    ? "尚无样本。Phase 4 P5 开放上传 API 后再添加。"
                    : "没有符合分类的样本。"}
                </td>
              </tr>
            )}
            {filtered.map((s) => (
              <tr key={s.id}>
                <td>
                  <div className="fname">
                    <span className="ic">DOC</span>
                    <span className="nm" title={s.name}>
                      {s.name}
                      <small>{s.storage_path}</small>
                    </span>
                  </div>
                </td>
                <td>
                  <span className="badge">{s.category}</span>
                </td>
                <td>
                  <span className="numcell tnum">{s.expected_issues_count}</span>
                </td>
                <td className="mono-cell">{s.uploaded_by}</td>
                <td className="mono-cell">{fmt(s.uploaded_at)}</td>
                <td>
                  <div className="row-acts" style={{ opacity: 0.4 }}>
                    <button className="ic" type="button" disabled title="待实施">{I.refresh}</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="muted" style={{ fontSize: 11.5, marginTop: 14, lineHeight: 1.7 }}>
        · 样本是 detector 回归测试的 ground-truth 文档 + 期望 issues 标注。<br />
        · 跑回归 = 用全部样本跑一次 detector pipeline,对比每条 issue 是否命中(precision/recall)。<br />
        · 完整 RegressionRun + UI 在 plan Task 24-26 (P5) 实现。
      </div>
    </div>
  );
}

function fmt(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
