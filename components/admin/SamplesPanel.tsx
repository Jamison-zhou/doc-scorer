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
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>STUDIO · 样本与回归</span>
          </div>
          <h1 className="page-title at-h2" style={{ fontFamily: "var(--font-display)", marginTop: 4 }}>样本与回归测试</h1>
          <p className="page-sub" style={{ color: "var(--ink-3)", fontFamily: "var(--font-mono)", fontSize: 11.5 }}>
            标准答案样本库 · 周期性回归对比 · 修改样本期望问题后跑一次回归,看检测项有没有退化
          </p>
        </div>
        <div className="flex gap8">
          <button className="at-btn btn" type="button" disabled title="回归测试功能待实现">
            {I.refresh} 跑回归
          </button>
          <button className="at-btn at-btn-solid btn primary" type="button" disabled title="样本上传接口待实现">
            {I.plus} 添加样本
          </button>
        </div>
      </div>

      <div
        className="at-card"
        style={{
          marginBottom: 16,
          padding: "12px 18px",
          borderLeft: "3px solid var(--gold)",
          fontSize: 12.5,
          color: "var(--ink-2)",
          lineHeight: 1.6,
        }}
      >
        <b style={{ color: "var(--terra)", fontFamily: "var(--font-display)", fontSize: 15 }}>功能开发中</b>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: 11.5 }}> · 本页当前仅可浏览样本列表,添加样本和跑回归对比计划在 P5 阶段实施 (Task 24-26)。</span>
        <br />
        <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-3)" }}>改完检测规则 / Prompt / 模型,可以一键跑全样本回归,自动算通过率,看本次改动是否引起检测能力退化。</span>
      </div>

      {/* KPI strip */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 16 }}>
        {[
          { label: "样本总数", v: String(rows.length), sub: `${categories.length} 个分类` },
          { label: "期望问题总数", v: String(totalExpected), sub: "所有样本标注的期望问题之和" },
          { label: "上次回归", v: "—", sub: "回归测试待接入" },
          { label: "通过率", v: "—", sub: "回归测试待接入" },
        ].map((k) => (
          <div key={k.label} className="at-card" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div className="at-card-eyebrow">{k.label}</div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 36, lineHeight: 1, letterSpacing: "-0.02em", color: "var(--terra)" }}>{k.v}</div>
            <div style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, color: "var(--ink-3)" }}>{k.sub}</div>
          </div>
        ))}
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

      <div className="at-card table-wrap" style={{ padding: 0, overflow: "hidden" }}>
        <table className="at-tbl tbl">
          <thead>
            <tr>
              <th style={{ width: "30%" }}>样本名</th>
              <th style={{ width: "16%" }}>分类</th>
              <th style={{ width: "12%" }}>期望问题数</th>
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
                    ? "还没有样本。后续阶段开放上传接口后再添加。"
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

      <div style={{ fontSize: 11.5, marginTop: 14, lineHeight: 1.7, color: "var(--ink-3)", fontFamily: "var(--font-mono)" }}>
        · 样本就是检测项回归测试的标准答案文档 + 期望检出问题的标注。<br />
        · 跑回归 = 用全部样本跑一遍检测流程,对比每条问题是否命中(精确率 / 召回率)。<br />
        · 完整回归测试 + 界面在后续阶段实现。
      </div>
    </div>
  );
}

function fmt(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
