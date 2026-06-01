/**
 * Atelier · 管理总览 — 工作室总览 (玻璃 KPI + sparkline + chart + 团队卡片)
 */

import Link from "next/link";
import { atelierCss, AtelierSprig } from "../sharedCss";

export const metadata = { title: "Atelier · Admin — doc-scorer" };

const TEAM = [
  { name: "周剑辉", role: "Senior · 总编", c: 312, s: 87, badge: "✦", tone: "terra" },
  { name: "舒均坤", role: "Director · 总监", c: 184, s: 91, badge: "✦", tone: "ink" },
  { name: "郭叮叮", role: "PM",            c: 211, s: 84, badge: "·", tone: "ink" },
  { name: "董圆媛", role: "PM",            c: 168, s: 82, badge: "·", tone: "ink" },
  { name: "施新华", role: "PM",            c: 156, s: 79, badge: "·", tone: "ink" },
  { name: "毛宏鹏", role: "PM",            c: 128, s: 81, badge: "·", tone: "ink" },
  { name: "关新",   role: "PM",            c: 134, s: 80, badge: "·", tone: "ink" },
  { name: "袁志鹏", role: "PM",            c: 117, s: 78, badge: "·", tone: "ink" },
];

const ACTIVITY = [
  { t: "2 m", who: "周剑辉", what: "完成审稿", meta: "扬子石化-数字化工厂总体方案-v3 · 47/D+", warn: false },
  { t: "8 m", who: "施新华", what: "启动新检测", meta: "中信银行-反洗钱风控平台-需求规格书.docx", warn: false },
  { t: "12 m", who: "白建华", what: "检测失败", meta: "华润集团-数据中台一期-技术需求.docx · LLM_TIMEOUT", warn: true },
  { t: "1 h", who: "舒均坤", what: "导出案例库 CSV", meta: "近 30 天 · 211 条 · 4.2 MB", warn: false },
  { t: "今早", who: "郭叮叮", what: "新增 LLM Provider", meta: "smart-mind · openai 协议", warn: false },
];

function spark(pts: number[], w = 100, h = 28) {
  const min = Math.min(...pts), max = Math.max(...pts), rng = max - min || 1;
  return pts.map((p, i) => `${i ? "L" : "M"} ${(i / (pts.length - 1)) * w} ${h - ((p - min) / rng) * h}`).join(" ");
}

export default function AtelierAdmin() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: atelierCss }} />
      <div className="at-root">
        <header className="at-nav">
          <div className="at-nav-l">
            <Link href="/design-preview" className="at-back">←</Link>
            <span className="at-brand"><span className="at-brand-mark">✦</span> doc-scorer</span>
            <span className="at-nav-sep">/</span>
            <span className="at-nav-section"><em>Studio · Overview</em></span>
          </div>
          <div className="at-nav-r">
            <button className="at-btn" style={{ padding: "8px 14px", fontSize: 12.5 }}>本周</button>
            <button className="at-btn at-btn-active" style={{ padding: "8px 14px", fontSize: 12.5 }}>本月</button>
            <button className="at-btn" style={{ padding: "8px 14px", fontSize: 12.5 }}>本季</button>
            <span className="at-avatar">A</span>
          </div>
        </header>

        <main className="at-main">
          <div className="at-eyebrow">
            <span className="at-eyebrow-rule" />
            <span>STUDIO · 工作室总览</span>
            <span className="at-mute" style={{ color: "var(--ink-4)" }}>·</span>
            <span className="at-mono" style={{ color: "var(--ink-3)" }}>2026 / 05 · MTD</span>
          </div>

          <h1 className="at-h1">
            这一<em>季度</em>,你们一共改了 <em>1 712</em> 份稿。
          </h1>

          {/* KPI strip with sparklines */}
          <section style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginBottom: 22 }}>
            {[
              { k: "本月审稿", v: "184", unit: "篇", delta: "+ 23.4%", up: true, spark: [12,14,18,22,28,32,38,44,51], color: "var(--terra)" },
              { k: "团队均分", v: "B", unit: "/ 80.3", delta: "+ 4 分", up: true, spark: [72,73,71,74,76,75,78,79,80], color: "var(--ink)" },
              { k: "高危占比", v: "23", unit: "%", delta: "− 6.1%", up: false, spark: [29,28,30,27,26,25,24,24,23], color: "var(--terra)" },
              { k: "活跃售前", v: "27", unit: "/ 32", delta: "持平", up: null, spark: [25,26,27,27,26,27,27,27,27], color: "var(--sage)" },
            ].map((kpi) => (
              <div key={kpi.k} className="at-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div className="at-card-eyebrow">{kpi.k}</div>
                <div style={{
                  fontFamily: "var(--serif)", fontSize: 56, lineHeight: 1,
                  letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums",
                  color: kpi.color,
                }}>
                  {kpi.v}
                  <span style={{
                    fontSize: 18, color: "var(--ink-3)", marginLeft: 4,
                    fontStyle: "italic",
                  }}>{kpi.unit}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", marginTop: 4 }}>
                  <span style={{
                    fontFamily: "var(--mono)", fontSize: 11.5,
                    color: kpi.up === true ? "var(--sage)" : kpi.up === false ? "var(--terra)" : "var(--ink-3)",
                  }}>
                    {kpi.up === true ? "↗" : kpi.up === false ? "↘" : "→"} {kpi.delta}
                  </span>
                  <svg viewBox="0 0 100 28" width="100" height="28">
                    <path d={spark(kpi.spark)} fill="none"
                          stroke={kpi.up === true ? "var(--sage)" : kpi.up === false ? "var(--terra)" : "var(--ink-3)"}
                          strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              </div>
            ))}
          </section>

          {/* throughput chart */}
          <section className="at-card" style={{ padding: "22px 26px 16px", marginBottom: 22 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14 }}>
              <div>
                <div className="at-card-eyebrow">THROUGHPUT · 每日审稿量</div>
                <div className="at-h2" style={{ fontSize: 28, marginTop: 4 }}><em>稳步上升,</em>但周末断崖。</div>
              </div>
              <div style={{ display: "flex", gap: 14, alignItems: "center", fontFamily: "var(--mono)", fontSize: 11, color: "var(--ink-3)" }}>
                <span><i style={{ display: "inline-block", width: 8, height: 8, background: "var(--terra)", borderRadius: 99, marginRight: 6, verticalAlign: "middle" }} /> 本月</span>
                <span><i style={{ display: "inline-block", width: 8, height: 8, background: "var(--ink-4)", borderRadius: 99, marginRight: 6, verticalAlign: "middle" }} /> 上月</span>
              </div>
            </div>
            <svg viewBox="0 0 720 220" style={{ width: "100%", height: "auto", display: "block" }}>
              <defs>
                <linearGradient id="at-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="oklch(0.55 0.16 35 / 0.30)" />
                  <stop offset="100%" stopColor="oklch(0.55 0.16 35 / 0)" />
                </linearGradient>
              </defs>
              {[0,1,2,3,4].map((i) => (
                <line key={i} x1="0" x2="720" y1={40 + i * 40} y2={40 + i * 40}
                  stroke="oklch(0.86 0.02 75)" strokeWidth="1" strokeDasharray={i === 4 ? "0" : "2 4"} />
              ))}
              <path d="M 0 130 L 60 142 L 120 138 L 180 144 L 240 124 L 300 132 L 360 110 L 420 118 L 480 106 L 540 116 L 600 96 L 660 122 L 720 134 L 720 200 L 0 200 Z"
                fill="oklch(0.92 0.02 75 / 0.7)" stroke="oklch(0.78 0.025 75)" strokeWidth="1.2" />
              <path d="M 0 110 L 60 102 L 120 88 L 180 96 L 240 76 L 300 92 L 360 60 L 420 78 L 480 50 L 540 68 L 600 38 L 660 92 L 720 80 L 720 200 L 0 200 Z"
                fill="url(#at-area)" />
              <path d="M 0 110 L 60 102 L 120 88 L 180 96 L 240 76 L 300 92 L 360 60 L 420 78 L 480 50 L 540 68 L 600 38 L 660 92 L 720 80"
                fill="none" stroke="var(--terra)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="600" cy="38" r="6" fill="var(--terra)" />
              <circle cx="600" cy="38" r="11" fill="oklch(0.55 0.16 35 / 0.20)" />
              <text x="600" y="22" textAnchor="middle" fontSize="11" fontFamily='"JetBrains Mono"' fill="var(--ink)">peak · 51</text>
              {["W1","W2","W3","W4","W5"].map((l, i) => (
                <text key={l} x={i * 180} y={216} fontSize="11" fontFamily='"JetBrains Mono"' fill="var(--ink-3)">{l}</text>
              ))}
            </svg>
          </section>

          {/* deckle */}
          <div className="at-deckle"><span className="at-deckle-ico">✦</span></div>

          {/* team + activity */}
          <section style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr", gap: 16 }}>
            {/* TEAM */}
            <div>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 14 }}>
                <h2 className="at-h2"><em>本月最严谨</em> 八位编辑</h2>
                <Link href="#" style={{ color: "var(--terra)", fontFamily: "var(--mono)", fontSize: 12, textDecoration: "none" }}>查看全部 11 →</Link>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12 }}>
                {TEAM.map((m, i) => (
                  <div key={m.name} className="at-card" style={{
                    display: "grid",
                    gridTemplateColumns: "auto 1fr auto",
                    gap: 14, alignItems: "center",
                    padding: "16px 18px",
                  }}>
                    <span style={{
                      width: 36, height: 36, borderRadius: 999,
                      display: "grid", placeItems: "center",
                      background: m.tone === "terra" ? "var(--terra-soft)" : "oklch(0.92 0.02 75)",
                      color: m.tone === "terra" ? "var(--terra)" : "var(--ink)",
                      fontFamily: "var(--serif)", fontSize: 18, fontStyle: "italic",
                    }}>{m.badge}</span>
                    <div>
                      <div style={{ fontFamily: "var(--serif)", fontSize: 22, lineHeight: 1, letterSpacing: "-0.015em" }}>{m.name}</div>
                      <div className="at-mono at-mute" style={{ fontSize: 11, marginTop: 2, letterSpacing: "0.04em" }}>{m.role}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontFamily: "var(--serif)", fontSize: 24, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>{m.s}</div>
                      <div className="at-mute" style={{ fontSize: 11, fontFamily: "var(--mono)" }}>{m.c} 案例</div>
                    </div>
                    <div style={{ gridColumn: "1 / -1", marginTop: 4, fontSize: 11, color: "var(--ink-3)", fontFamily: "var(--mono)" }}>
                      <span style={{
                        display: "inline-block", height: 4, borderRadius: 99,
                        width: `${m.s}%`, maxWidth: "100%",
                        background: "linear-gradient(90deg, var(--terra), oklch(0.62 0.14 38))",
                        verticalAlign: "middle", marginRight: 8,
                      }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* ACTIVITY */}
            <div>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 14 }}>
                <h2 className="at-h2"><em>过去半小时</em></h2>
                <span style={{ fontFamily: "var(--mono)", fontSize: 11, color: "var(--sage)" }}>● live</span>
              </div>
              <div className="at-card" style={{ padding: "10px 22px" }}>
                {ACTIVITY.map((a, i) => (
                  <div key={i} style={{
                    display: "grid", gridTemplateColumns: "16px 1fr auto", gap: 14, alignItems: "start",
                    padding: "12px 0",
                    borderTop: i > 0 ? "1px solid var(--line)" : "0",
                  }}>
                    <span style={{
                      width: 10, height: 10, borderRadius: 999, marginTop: 6,
                      background: a.warn ? "var(--terra)" : "var(--sage)",
                      boxShadow: `0 0 0 4px ${a.warn ? "oklch(0.55 0.16 35 / 0.15)" : "oklch(0.50 0.07 175 / 0.18)"}`,
                    }} />
                    <div>
                      <div style={{ fontSize: 14 }}><b>{a.who}</b> {a.what}</div>
                      <div className="at-mono at-mute" style={{ fontSize: 11.5, marginTop: 2 }}>{a.meta}</div>
                    </div>
                    <span className="at-mono at-mute" style={{ fontSize: 11, whiteSpace: "nowrap" }}>{a.t}</span>
                  </div>
                ))}
              </div>

              <div style={{ marginTop: 22 }}>
                <div className="at-card-eyebrow" style={{ marginBottom: 10 }}>SHORTCUTS · 快捷</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {[
                    { ico: "+", t: "新增团队成员", s: "从花名册导入" },
                    { ico: "↓", t: "导出本月案例", s: "CSV / Excel" },
                    { ico: "⚙", t: "LLM Provider 配置", s: "3 启用 · 1 待测" },
                  ].map((q) => (
                    <Link key={q.t} href="#" style={{
                      display: "flex", alignItems: "center", gap: 14,
                      padding: "12px 14px",
                      background: "oklch(1 0 0 / 0.6)",
                      border: "1px solid var(--line)",
                      borderRadius: 14,
                      textDecoration: "none", color: "var(--ink)",
                      transition: "all 200ms",
                    }}>
                      <span style={{
                        width: 32, height: 32, borderRadius: 10,
                        display: "grid", placeItems: "center",
                        background: "var(--terra-soft)",
                        color: "var(--terra)",
                        fontFamily: "var(--serif)", fontSize: 18, fontStyle: "italic",
                      }}>{q.ico}</span>
                      <div>
                        <div style={{ fontWeight: 500, fontSize: 13.5 }}>{q.t}</div>
                        <div style={{ fontSize: 11.5, color: "var(--ink-3)", marginTop: 2 }}>{q.s}</div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </main>

        <footer className="at-foot">
          <span>doc-scorer · the atelier · admin</span>
          <span className="at-foot-c"><em>「数字会让人冷静,故事让人继续工作。」</em></span>
          <span>studio · 001</span>
        </footer>
      </div>
    </>
  );
}
