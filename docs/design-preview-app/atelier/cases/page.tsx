/**
 * Atelier · 管理 · 作品集 — 案例库 (KPI + 卡片网格)
 */

import Link from "next/link";
import { atelierCss, AtelierSprig } from "../sharedCss";

export const metadata = { title: "Atelier · Cases — doc-scorer" };

const CASES = [
  { id: "DS-2026-0231", title: "扬子石化-数字化工厂", outcome: "standard", solution: "标准模块 v3.2", owner: "周剑辉", score: 87, when: "今天" },
  { id: "DS-2026-0230", title: "中信银行-反洗钱风控", outcome: "standard", solution: "金融行业 v2.8", owner: "施新华", score: 82, when: "今天" },
  { id: "DS-2026-0228", title: "国家电网-巡检无人机", outcome: "standard", solution: "工业制造 v1.4", owner: "毛宏鹏", score: 91, when: "昨天" },
  { id: "DS-2026-0226", title: "三峡集团-水电站智能巡检", outcome: "custom", solution: "大量定制 (75% 新内容)", owner: "毛宏鹏", score: 78, when: "昨天" },
  { id: "DS-2026-0225", title: "南方电网-虚拟电厂调度", outcome: "standard", solution: "标准模块 v3.1", owner: "袁志鹏", score: 85, when: "2 天前" },
  { id: "DS-2026-0224", title: "中粮集团-供应链协同", outcome: "draft", solution: "(尚未挂方案)", owner: "郭叮叮", score: 87, when: "2 天前" },
  { id: "DS-2026-0222", title: "某省级公安-情指勤一体化", outcome: "failed", solution: "(被否)", owner: "白建华", score: 55, when: "3 天前" },
  { id: "DS-2026-0220", title: "某保险公司-理赔风控平台", outcome: "standard", solution: "金融行业 v2.0", owner: "方凯", score: 79, when: "3 天前" },
  { id: "DS-2026-0218", title: "某城商行-数字员工平台", outcome: "draft", solution: "(尚未挂方案)", owner: "方凯", score: 50, when: "4 天前" },
];

const LBL: Record<string, string> = { draft: "待复盘", standard: "用了标准", custom: "大量定制", failed: "失败 / 被否" };
const TAG: Record<string, string> = { draft: "at-tag-draft", standard: "at-tag-ok", custom: "at-tag-custom", failed: "at-tag-fail" };

export default function AtelierCases() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: atelierCss }} />
      <div className="at-root">
        <header className="at-nav">
          <div className="at-nav-l">
            <Link href="/design-preview" className="at-back">←</Link>
            <span className="at-brand"><span className="at-brand-mark">✦</span> doc-scorer</span>
            <span className="at-nav-sep">/</span>
            <span className="at-nav-section"><em>Portfolio · Cases</em></span>
          </div>
          <div className="at-nav-r">
            <button className="at-btn">导出 CSV</button>
            <button className="at-btn at-btn-solid">+ 新增案例</button>
          </div>
        </header>

        <main className="at-main">
          <div className="at-eyebrow">
            <span className="at-eyebrow-rule" />
            <span>PORTFOLIO &middot; 作品集</span>
            <span style={{ color: "var(--ink-4)" }}>·</span>
            <span className="at-mono" style={{ color: "var(--ink-3)" }}>231 / quarter</span>
          </div>
          <h1 className="at-h1">
            一座 <em>慢慢长高</em> 的方案库。
          </h1>

          {/* KPI strip */}
          <section style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 14, marginBottom: 28 }}>
            {[
              { k: "本月新增", v: "23", unit: "篇", color: "var(--ink)" },
              { k: "用了标准", v: "184", unit: "占 80%", color: "var(--sage)" },
              { k: "大量定制", v: "27", unit: "占 12%", color: "oklch(0.55 0.15 70)" },
              { k: "待复盘", v: "11", unit: "draft", color: "var(--ink-2)" },
              { k: "失败 / 被否", v: "9", unit: "需复盘", color: "var(--terra)" },
            ].map((kpi) => (
              <div key={kpi.k} className="at-card" style={{ padding: "18px 22px" }}>
                <div className="at-card-eyebrow">{kpi.k}</div>
                <div style={{
                  fontFamily: "var(--serif)", fontSize: 56, fontWeight: 400,
                  lineHeight: 1, letterSpacing: "-0.03em",
                  fontVariantNumeric: "tabular-nums",
                  color: kpi.color, marginTop: 6,
                }}>{kpi.v}</div>
                <div className="at-mute" style={{ fontSize: 11.5, fontFamily: "var(--mono)", marginTop: 4 }}>{kpi.unit}</div>
              </div>
            ))}
          </section>

          {/* filter */}
          <section style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 22, flexWrap: "wrap" }}>
            {[["全部 231", true], ["待复盘 11", false], ["用了标准 184", false], ["大量定制 27", false], ["失败 9", false]].map(([lbl, active]) => (
              <button key={lbl as string} className={`at-btn ${active ? "at-btn-active" : ""}`} style={{ padding: "8px 16px", fontSize: 12.5 }}>{lbl}</button>
            ))}
            <div style={{ flex: 1 }} />
            <input className="at-input" placeholder="搜索案例 / 客户 / 方案…" style={{ flexBasis: 280 }} />
          </section>

          {/* card grid */}
          <section style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
            {CASES.map((c) => (
              <article key={c.id} className="at-card" style={{
                display: "flex", flexDirection: "column", gap: 12, minHeight: 220,
                position: "relative", overflow: "hidden",
              }}>
                {c.outcome === "standard" && (
                  <div style={{ position: "absolute", top: 14, right: 16, opacity: 0.7 }}>
                    <AtelierSprig size={14} />
                  </div>
                )}
                <header style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
                  <span className="at-mono at-mute" style={{ fontSize: 11 }}>{c.id}</span>
                  <span className={`at-tag ${TAG[c.outcome]}`}>{LBL[c.outcome]}</span>
                </header>
                <h3 style={{
                  fontFamily: "var(--serif)", fontSize: 24, fontWeight: 400,
                  letterSpacing: "-0.015em", margin: 0, lineHeight: 1.2,
                  fontVariationSettings: '"opsz" 96, "SOFT" 50',
                }}>{c.title}</h3>
                <div style={{
                  fontFamily: "var(--serif)", fontStyle: "italic",
                  fontSize: 15.5, lineHeight: 1.5, color: "var(--ink-2)",
                  borderLeft: "2px solid var(--line-2)", paddingLeft: 12,
                }}>「{c.solution}」</div>
                <div style={{ flex: 1 }} />
                <footer style={{
                  display: "flex", justifyContent: "space-between", alignItems: "end",
                  borderTop: "1px solid var(--line)", paddingTop: 12,
                  fontSize: 12.5,
                }}>
                  <div>
                    <div className="at-mono" style={{ fontSize: 9.5, letterSpacing: "0.20em", color: "var(--ink-4)", textTransform: "uppercase" }}>归档</div>
                    <div><em style={{ fontSize: 16 }}>{c.owner}</em> · {c.when}</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontFamily: "var(--serif)", fontSize: 32, lineHeight: 1, color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>{c.score}</div>
                    <div className="at-mono at-mute" style={{ fontSize: 11 }}>/ 100</div>
                  </div>
                </footer>
              </article>
            ))}
          </section>

          <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 32 }}>
            <button className="at-btn" style={{ padding: "8px 16px", fontSize: 12.5 }}>← 上页</button>
            <button className="at-btn at-btn-active" style={{ padding: "8px 14px", fontSize: 12.5 }}>1</button>
            <button className="at-btn" style={{ padding: "8px 14px", fontSize: 12.5 }}>2</button>
            <button className="at-btn" style={{ padding: "8px 14px", fontSize: 12.5 }}>…</button>
            <button className="at-btn" style={{ padding: "8px 16px", fontSize: 12.5 }}>下页 →</button>
          </div>
        </main>

        <footer className="at-foot">
          <span>doc-scorer · the atelier · portfolio</span>
          <span className="at-foot-c"><em>「一份方案,胜过百次解释。」</em></span>
          <span>portfolio · 231</span>
        </footer>
      </div>
    </>
  );
}
