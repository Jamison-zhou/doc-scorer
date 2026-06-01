/**
 * Vellum · 管理总览 — 研究室总览 (双栏 KPI + chart + roster)
 */

import Link from "next/link";
import { vellumCss, VellumSeal } from "../sharedCss";

export const metadata = { title: "Vellum · Admin — doc-scorer" };

const TEAM = [
  { name: "周剑辉", role: "Senior · 总编", c: 312, s: 87 },
  { name: "舒均坤", role: "Director · 总监", c: 184, s: 91 },
  { name: "郭叮叮", role: "PM",            c: 211, s: 84 },
  { name: "董圆媛", role: "PM",            c: 168, s: 82 },
  { name: "施新华", role: "PM",            c: 156, s: 79 },
  { name: "毛宏鹏", role: "PM",            c: 128, s: 81 },
  { name: "关新",   role: "PM",            c: 134, s: 80 },
  { name: "袁志鹏", role: "PM",            c: 117, s: 78 },
];

const ACTIVITY = [
  { t: "2 m", who: "周剑辉", what: "完成审稿", meta: "扬子石化-数字化工厂总体方案-v3 · 47/D+", warn: false },
  { t: "8 m", who: "施新华", what: "启动新检测", meta: "中信银行-反洗钱风控平台-需求规格书.docx", warn: false },
  { t: "12 m", who: "白建华", what: "检测失败", meta: "华润集团-数据中台一期-技术需求.docx · LLM_TIMEOUT", warn: true },
  { t: "1 h", who: "舒均坤", what: "导出案例库", meta: "近 30 天 · 211 条 · 4.2 MB", warn: false },
  { t: "今早", who: "郭叮叮", what: "新增 LLM Provider", meta: "smart-mind · openai 协议", warn: false },
];

function spark(pts: number[], w = 100, h = 28) {
  const min = Math.min(...pts), max = Math.max(...pts), rng = max - min || 1;
  return pts.map((p, i) => `${i ? "L" : "M"} ${(i / (pts.length - 1)) * w} ${h - ((p - min) / rng) * h}`).join(" ");
}

export default function VellumAdmin() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: vellumCss }} />
      <div className="vl-root">
        <header className="vl-mast">
          <div className="vl-mast-rail">
            <Link href="/design-preview" className="vl-mast-back">← 返回方向选择</Link>
            <span>VOL. 04 · ISSUE 12</span>
            <span className="vl-mast-tag">CHAPTER 4 · STUDIO</span>
            <span>2026 / 05 · MTD</span>
          </div>
          <div className="vl-mast-row">
            <div className="vl-mast-brand">
              <span className="vl-mast-monogram">D.S.</span>
              <span className="vl-mast-name">doc-scorer</span>
              <span className="vl-mast-section">— STUDIO OVERVIEW · ADMIN</span>
            </div>
            <div className="vl-mast-meta">
              <button className="vl-btn" style={{ padding: "6px 12px", fontSize: 10 }}>本周</button>
              <button className="vl-btn vl-btn-active" style={{ padding: "6px 12px", fontSize: 10 }}>本月</button>
              <button className="vl-btn" style={{ padding: "6px 12px", fontSize: 10 }}>本季</button>
            </div>
          </div>
        </header>

        <main className="vl-main">
          <span className="vl-eyebrow">
            <span className="vl-eyebrow-num">SECTION IV</span>
            <span>STUDIO OVERVIEW &middot; 研究室总览</span>
          </span>

          <h1 className="vl-h1">
            这一<em>季度</em>,你们一共改了 <em>1 712</em> 份稿。
          </h1>

          {/* KPI 4 列 hairline */}
          <section style={{
            display: "grid", gridTemplateColumns: "repeat(4, 1fr)",
            border: "1px solid var(--rule)", borderRadius: 4,
            background: "var(--paper)", marginBottom: 22,
          }}>
            {[
              { k: "本月审稿", v: "184", unit: "篇", delta: "+ 23.4%", up: true, spark: [12,14,18,22,28,32,38,44,51], color: "var(--vermilion)" },
              { k: "团队均分", v: "B", unit: "/ 80.3", delta: "+ 4 分", up: true, spark: [72,73,71,74,76,75,78,79,80], color: "var(--ink)" },
              { k: "高危占比", v: "23", unit: "%", delta: "− 6.1%", up: false, spark: [29,28,30,27,26,25,24,24,23], color: "var(--vermilion)" },
              { k: "活跃售前", v: "27", unit: "/ 32", delta: "持平", up: null, spark: [25,26,27,27,26,27,27,27,27], color: "var(--leaf)" },
            ].map((kpi, i) => (
              <div key={kpi.k} style={{
                padding: "20px 24px",
                borderRight: i < 3 ? "1px solid var(--line)" : "0",
                display: "flex", flexDirection: "column", gap: 8,
              }}>
                <div className="vl-mono vl-mute" style={{ fontSize: 10, letterSpacing: "0.20em", textTransform: "uppercase" }}>{kpi.k}</div>
                <div style={{
                  fontFamily: "var(--serif)", fontSize: 56, lineHeight: 1,
                  letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums",
                  color: kpi.color,
                }}>
                  {kpi.v}
                  <span style={{ fontSize: 18, color: "var(--ink-3)", marginLeft: 4, fontStyle: "italic" }}>{kpi.unit}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end" }}>
                  <span style={{
                    fontFamily: "var(--mono)", fontSize: 11,
                    color: kpi.up === true ? "var(--leaf)" : kpi.up === false ? "var(--vermilion)" : "var(--ink-3)",
                  }}>
                    {kpi.up === true ? "↗" : kpi.up === false ? "↘" : "→"} {kpi.delta}
                  </span>
                  <svg viewBox="0 0 100 28" width="80" height="22">
                    <path d={spark(kpi.spark)} fill="none"
                      stroke={kpi.up === true ? "var(--leaf)" : kpi.up === false ? "var(--vermilion)" : "var(--ink-3)"}
                      strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              </div>
            ))}
          </section>

          {/* throughput chart */}
          <section className="vl-box" style={{ padding: "22px 26px 14px", marginBottom: 22 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14 }}>
              <div>
                <div className="vl-mono vl-mute" style={{ fontSize: 10, letterSpacing: "0.20em", textTransform: "uppercase", marginBottom: 4 }}>FIG. 01 · WEEKLY THROUGHPUT</div>
                <div className="vl-h2" style={{ fontSize: 26 }}><em>稳步上升,</em>但周末断崖。</div>
              </div>
              <div style={{ display: "flex", gap: 14, alignItems: "center", fontFamily: "var(--mono)", fontSize: 10.5, color: "var(--ink-3)", letterSpacing: "0.04em" }}>
                <span><i style={{ display: "inline-block", width: 8, height: 8, background: "var(--vermilion)", borderRadius: 99, marginRight: 6, verticalAlign: "middle" }} /> 本月</span>
                <span><i style={{ display: "inline-block", width: 8, height: 8, background: "var(--ink-4)", borderRadius: 99, marginRight: 6, verticalAlign: "middle" }} /> 上月</span>
              </div>
            </div>
            <svg viewBox="0 0 720 200" style={{ width: "100%", height: "auto", display: "block" }}>
              {[0,1,2,3].map((i) => (
                <line key={i} x1="0" x2="720" y1={40 + i * 40} y2={40 + i * 40}
                  stroke="oklch(0.85 0.015 230)" strokeWidth="1" strokeDasharray={i === 3 ? "0" : "2 4"} />
              ))}
              {/* prev mo dim */}
              <path d="M 0 130 L 60 142 L 120 138 L 180 144 L 240 124 L 300 132 L 360 110 L 420 118 L 480 106 L 540 116 L 600 96 L 660 122 L 720 134"
                fill="none" stroke="oklch(0.65 0.02 230)" strokeWidth="1.4" strokeDasharray="3 4" />
              {/* this mo */}
              <path d="M 0 110 L 60 102 L 120 88 L 180 96 L 240 76 L 300 92 L 360 60 L 420 78 L 480 50 L 540 68 L 600 38 L 660 92 L 720 80"
                fill="none" stroke="var(--vermilion)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="600" cy="38" r="5" fill="var(--vermilion)" />
              <text x="600" y="22" textAnchor="middle" fontSize="11" fontFamily='"JetBrains Mono"' fill="var(--ink)">peak · 51</text>
              {["W1","W2","W3","W4","W5"].map((l, i) => (
                <text key={l} x={i * 180} y={196} fontSize="11" fontFamily='"JetBrains Mono"' fill="var(--ink-3)">{l}</text>
              ))}
            </svg>
          </section>

          <hr className="vl-rule-double" />

          {/* team + activity in vl-grid */}
          <div className="vl-grid">
            <div>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 14 }}>
                <span className="vl-eyebrow">
                  <span className="vl-eyebrow-num">SECTION V</span>
                  <span>ROSTER &middot; 编辑名册</span>
                </span>
                <Link href="#" style={{ color: "var(--oxford)", fontFamily: "var(--mono)", fontSize: 11, textDecoration: "none" }}>查看全部 11 →</Link>
              </div>

              <table className="vl-tbl">
                <thead>
                  <tr>
                    <th style={{ width: 36 }}>№</th>
                    <th>姓名</th>
                    <th>职级</th>
                    <th className="vl-r">案例</th>
                    <th className="vl-r">均分</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {TEAM.map((m, i) => (
                    <tr key={m.name}>
                      <td style={{ fontFamily: "var(--serif)", fontStyle: "italic", color: "var(--vermilion)", fontSize: 16 }}>{i + 1}.</td>
                      <td><b style={{ fontFamily: "var(--serif)", fontSize: 18, fontWeight: 400 }}>{m.name}</b></td>
                      <td className="vl-mono vl-mute" style={{ fontSize: 11.5, letterSpacing: "0.04em" }}>{m.role}</td>
                      <td className="vl-r vl-mono">{m.c}</td>
                      <td className="vl-r">
                        <span style={{ fontFamily: "var(--serif)", fontSize: 22, fontVariantNumeric: "tabular-nums" }}>{m.s}</span>
                      </td>
                      <td className="vl-r"><a href="#" className="vl-tbl-link">→</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <hr className="vl-rule" />

              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 14 }}>
                <span className="vl-eyebrow">
                  <span className="vl-eyebrow-num">SECTION VI</span>
                  <span>LIVE LOG &middot; 实时</span>
                </span>
                <span style={{ color: "var(--leaf)", fontFamily: "var(--mono)", fontSize: 11, letterSpacing: "0.06em" }}>● live · ↻ 5 s</span>
              </div>

              <div className="vl-box" style={{ padding: "10px 22px" }}>
                {ACTIVITY.map((a, i) => (
                  <div key={i} style={{
                    display: "grid", gridTemplateColumns: "70px 12px 1fr auto", gap: 14, alignItems: "start",
                    padding: "12px 0",
                    borderTop: i > 0 ? "1px solid var(--line)" : "0",
                  }}>
                    <span className="vl-mono vl-mute" style={{ fontSize: 11, letterSpacing: "0.06em" }}>{a.t}</span>
                    <span style={{
                      width: 8, height: 8, marginTop: 6,
                      background: a.warn ? "var(--vermilion)" : "var(--leaf)",
                    }} />
                    <div>
                      <div style={{ fontSize: 14 }}><b>{a.who}</b> {a.what}</div>
                      <div className="vl-mono vl-mute" style={{ fontSize: 11.5, marginTop: 2 }}>{a.meta}</div>
                    </div>
                    <span className="vl-mono" style={{ fontSize: 10, color: "var(--oxford)", letterSpacing: "0.10em", textTransform: "uppercase", padding: "2px 6px", border: "1px solid var(--line)", borderRadius: 3 }}>{a.warn ? "WARN" : "OK"}</span>
                  </div>
                ))}
              </div>
            </div>

            <aside className="vl-margin">
              <div className="vl-margin-note">
                <span className="vl-margin-num">[I]</span>
                <em>本月 184 篇</em> 较上月 +23.4%。趋势良好,但 W3 周末断崖至 38 篇/日,
                需 PM 主动归档而非堆到周一。
              </div>
              <div className="vl-margin-note">
                <span className="vl-margin-num">[II]</span>
                <em>团队均分 80.3</em> (B),较上季度 +4 分。
                top 3:舒均坤 91 / 国家电网毛宏鹏 81 / 周剑辉 87。
              </div>
              <div className="vl-margin-note">
                <span className="vl-margin-num">[III]</span>
                <em>高危占比 23%</em>(本月 41/178)较上月 -6.1%。
                目标:Q3 末 ≤ 18%。
              </div>

              <div style={{ marginTop: 28 }}>
                <div className="vl-mono vl-mute" style={{ fontSize: 10, letterSpacing: "0.20em", textTransform: "uppercase", marginBottom: 10 }}>SHORTCUTS</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {[
                    "+ 新增团队成员",
                    "↓ 导出本月案例 CSV",
                    "⚙ LLM Provider 配置",
                    "⌘ 权限矩阵审查",
                  ].map((q) => (
                    <Link key={q} href="#" style={{
                      padding: "8px 12px", borderRadius: 3,
                      border: "1px solid var(--line)",
                      background: "var(--paper)",
                      textDecoration: "none", color: "var(--ink-2)",
                      fontSize: 13, transition: "all 160ms",
                    }}>{q}</Link>
                  ))}
                </div>
              </div>
            </aside>
          </div>
        </main>

        <footer className="vl-foot">
          <span>doc-scorer · studio overview · admin</span>
          <span className="vl-foot-c"><em>「数字会让人冷静,故事让人继续工作。」</em></span>
          <span>vol. 04 · folio adm-001</span>
        </footer>
      </div>
    </>
  );
}
