/**
 * Vellum · 管理 · 作品集 — 案例文集 (论文式排版)
 */

import Link from "next/link";
import { vellumCss, VellumSeal } from "../sharedCss";

export const metadata = { title: "Vellum · Cases — doc-scorer" };

const CASES = [
  { id: "DS-2026-0231", title: "扬子石化-数字化工厂", outcome: "standard", solution: "标准模块 v3.2", owner: "周剑辉", score: 87, when: "今天" },
  { id: "DS-2026-0230", title: "中信银行-反洗钱风控", outcome: "standard", solution: "金融行业 v2.8", owner: "施新华", score: 82, when: "今天" },
  { id: "DS-2026-0228", title: "国家电网-巡检无人机", outcome: "standard", solution: "工业制造 v1.4", owner: "毛宏鹏", score: 91, when: "昨天" },
  { id: "DS-2026-0226", title: "三峡集团-水电站智能巡检", outcome: "custom", solution: "大量定制 (75% 新内容)", owner: "毛宏鹏", score: 78, when: "昨天" },
  { id: "DS-2026-0225", title: "南方电网-虚拟电厂调度", outcome: "standard", solution: "标准模块 v3.1", owner: "袁志鹏", score: 85, when: "2 天前" },
  { id: "DS-2026-0224", title: "中粮集团-供应链协同", outcome: "draft", solution: "(尚未挂方案)", owner: "郭叮叮", score: 87, when: "2 天前" },
  { id: "DS-2026-0222", title: "某省级公安-情指勤一体化", outcome: "failed", solution: "(被否)", owner: "白建华", score: 55, when: "3 天前" },
  { id: "DS-2026-0220", title: "某保险公司-理赔风控平台", outcome: "standard", solution: "金融行业 v2.0", owner: "方凯", score: 79, when: "3 天前" },
];

const LBL: Record<string, string> = { draft: "待复盘", standard: "用了标准", custom: "大量定制", failed: "失败 / 被否" };
const TAG: Record<string, string> = { draft: "vl-tag-draft", standard: "vl-tag-ok", custom: "vl-tag-custom", failed: "vl-tag-fail" };

export default function VellumCases() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: vellumCss }} />
      <div className="vl-root">
        <header className="vl-mast">
          <div className="vl-mast-rail">
            <Link href="/design-preview" className="vl-mast-back">← 返回方向选择</Link>
            <span>VOL. 04 · ISSUE 12</span>
            <span className="vl-mast-tag">CHAPTER 5 · COLLECTED CASES</span>
            <span>n = 231</span>
          </div>
          <div className="vl-mast-row">
            <div className="vl-mast-brand">
              <span className="vl-mast-monogram">D.S.</span>
              <span className="vl-mast-name">doc-scorer</span>
              <span className="vl-mast-section">— COLLECTED CASES &middot; PORTFOLIO</span>
            </div>
            <div className="vl-mast-meta">
              <button className="vl-btn">导出 CSV</button>
              <button className="vl-btn vl-btn-solid">+ 新增案例</button>
            </div>
          </div>
        </header>

        <main className="vl-main">
          <span className="vl-eyebrow">
            <span className="vl-eyebrow-num">SECTION VII</span>
            <span>COLLECTED CASES &middot; 案例文集</span>
          </span>

          <h1 className="vl-h1">
            一座 <em>慢慢长高</em> 的方案库。
          </h1>

          <div className="vl-grid">
            <div>
              {/* KPI 5 列 hairline */}
              <section style={{
                display: "grid", gridTemplateColumns: "repeat(5, 1fr)",
                border: "1px solid var(--rule)", borderRadius: 4,
                background: "var(--paper)", marginBottom: 22,
              }}>
                {[
                  { k: "本月新增", v: "23", unit: "篇", color: "var(--ink)" },
                  { k: "用了标准", v: "184", unit: "占 80%", color: "var(--leaf)" },
                  { k: "大量定制", v: "27", unit: "占 12%", color: "oklch(0.55 0.15 70)" },
                  { k: "待复盘", v: "11", unit: "draft", color: "var(--ink-2)" },
                  { k: "失败 / 被否", v: "9", unit: "需复盘", color: "var(--vermilion)" },
                ].map((kpi, i) => (
                  <div key={kpi.k} style={{
                    padding: "16px 18px",
                    borderRight: i < 4 ? "1px solid var(--line)" : "0",
                  }}>
                    <div className="vl-mono vl-mute" style={{ fontSize: 9.5, letterSpacing: "0.20em", textTransform: "uppercase" }}>{kpi.k}</div>
                    <div style={{
                      fontFamily: "var(--serif)", fontSize: 44, fontWeight: 400,
                      lineHeight: 1, letterSpacing: "-0.03em",
                      fontVariantNumeric: "tabular-nums",
                      color: kpi.color, marginTop: 6,
                    }}>{kpi.v}</div>
                    <div className="vl-mute" style={{ fontSize: 11, fontFamily: "var(--mono)", marginTop: 4 }}>{kpi.unit}</div>
                  </div>
                ))}
              </section>

              {/* filter */}
              <section style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 18, flexWrap: "wrap" }}>
                {[["全部 231", true], ["待复盘 11", false], ["用了标准 184", false], ["大量定制 27", false], ["失败 9", false]].map(([lbl, active]) => (
                  <button key={lbl as string} className={`vl-btn ${active ? "vl-btn-active" : ""}`} style={{ padding: "7px 14px", fontSize: 10.5 }}>{lbl}</button>
                ))}
                <div style={{ flex: 1 }} />
                <input className="vl-input" placeholder="搜索案例 / 客户 / 方案…" style={{ flexBasis: 260 }} />
              </section>

              {/* hairline cases */}
              <section style={{
                border: "1px solid var(--rule)", borderRadius: 4,
                background: "var(--paper)",
              }}>
                {CASES.map((c, i) => (
                  <article key={c.id} style={{
                    display: "grid", gridTemplateColumns: "44px 1fr 200px auto",
                    gap: 24, alignItems: "center",
                    padding: "20px 24px",
                    borderTop: i > 0 ? "1px solid var(--line)" : "0",
                    transition: "background 160ms",
                  }}>
                    <span style={{
                      fontFamily: "var(--serif)", fontStyle: "italic",
                      fontSize: 22, color: "var(--vermilion)",
                    }}>{i + 1}.</span>
                    <div>
                      <div className="vl-mono vl-mute" style={{ fontSize: 10.5, letterSpacing: "0.10em", marginBottom: 4 }}>{c.id}</div>
                      <h3 style={{
                        fontFamily: "var(--serif)", fontSize: 22, fontWeight: 400,
                        letterSpacing: "-0.015em", margin: "0 0 4px",
                      }}>{c.title}</h3>
                      <div style={{
                        fontFamily: "var(--serif)", fontStyle: "italic",
                        fontSize: 14.5, color: "var(--ink-2)",
                      }}>「{c.solution}」</div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}>
                      <span className={`vl-tag ${TAG[c.outcome]}`}>{LBL[c.outcome]}</span>
                      <span className="vl-mono vl-mute" style={{ fontSize: 11, letterSpacing: "0.06em" }}>
                        归档 <em style={{ color: "var(--ink-2)", fontFamily: "var(--serif)", fontSize: 14 }}>{c.owner}</em> · {c.when}
                      </span>
                    </div>
                    <div style={{ textAlign: "right", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                      <div style={{
                        fontFamily: "var(--serif)", fontSize: 36, lineHeight: 1,
                        fontVariantNumeric: "tabular-nums",
                        color: c.outcome === "failed" ? "var(--vermilion)" : "var(--ink)",
                      }}>{c.score}</div>
                      <div className="vl-mono vl-mute" style={{ fontSize: 10.5 }}>/ 100</div>
                    </div>
                  </article>
                ))}
              </section>

              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 16, fontFamily: "var(--mono)", fontSize: 11, color: "var(--ink-3)" }}>
                <span>FOLIO 1 / 29</span>
                <div style={{ display: "flex", gap: 6 }}>
                  <button className="vl-btn" style={{ padding: "6px 12px", fontSize: 10.5 }}>← 上页</button>
                  <button className="vl-btn vl-btn-active" style={{ padding: "6px 11px", fontSize: 10.5 }}>1</button>
                  <button className="vl-btn" style={{ padding: "6px 11px", fontSize: 10.5 }}>2</button>
                  <button className="vl-btn" style={{ padding: "6px 11px", fontSize: 10.5 }}>…</button>
                  <button className="vl-btn" style={{ padding: "6px 12px", fontSize: 10.5 }}>下页 →</button>
                </div>
              </div>
            </div>

            <aside className="vl-margin">
              <div className="vl-margin-note">
                <span className="vl-margin-num">[I]</span>
                每篇案例由「需求 run + 配套方案」组成。研发拿了方案才能正确实现需求,
                所以两者必须配对存档。
              </div>
              <div className="vl-margin-note">
                <span className="vl-margin-num">[II]</span>
                <em>用了标准 184</em> — 占 80%,大部分案例都能套已有标准。这是 PM 团队最有价值的资产。
              </div>
              <div className="vl-margin-note">
                <span className="vl-margin-num">[III]</span>
                <em>大量定制 27</em> — 12%,新内容比例 ≥ 50%。
                这部分应该提取出新的标准模块。
              </div>
              <div className="vl-margin-note">
                <span className="vl-margin-num">[IV]</span>
                <em>失败 9</em> — 客户否决或方案被推翻。需 PM 月会复盘,提取教训。
              </div>
            </aside>
          </div>
        </main>

        <footer className="vl-foot">
          <span>doc-scorer · collected cases · n = 231</span>
          <span className="vl-foot-c"><em>「一份方案,胜过百次解释。」</em></span>
          <span>vol. 04 · folio cas-001</span>
        </footer>
      </div>
    </>
  );
}
