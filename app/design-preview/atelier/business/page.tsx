/**
 * Atelier · 业务端 — 审稿成绩 (圆环仪表 + 衬线斜体内嵌)
 */

import Link from "next/link";
import { atelierCss, AtelierSprig } from "../sharedCss";

export const metadata = { title: "Atelier · Business — doc-scorer" };

export default function AtelierBusiness() {
  const score = 47;
  const grade = "D+";
  const C = 2 * Math.PI * 84;
  const dash = (score / 100) * C;

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: atelierCss }} />
      <div className="at-root">
        <header className="at-nav">
          <div className="at-nav-l">
            <Link href="/design-preview" className="at-back">←</Link>
            <span className="at-brand"><span className="at-brand-mark">✦</span> doc-scorer</span>
            <span className="at-nav-sep">/</span>
            <span className="at-nav-section"><em>Critique</em></span>
          </div>
          <div className="at-nav-r">
            <span className="at-pill">v3 · 4th</span>
            <span className="at-avatar">周</span>
          </div>
        </header>

        <main className="at-main">
          <div className="at-eyebrow">
            <span className="at-eyebrow-rule" />
            <span>SCORECARD &middot; 评分</span>
            <span className="at-mute" style={{ color: "var(--ink-4)" }}>·</span>
            <span className="at-mono" style={{ color: "var(--ink-3)" }}>2026-05-05 · 14:32 · 42 s</span>
          </div>

          <h1 className="at-h1">
            <em>「扬子石化」</em>这一稿,<br />
            问题不在多,<em>在于没把手</em>。
          </h1>

          {/* hero: dial + breakdown + meta */}
          <section style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 16 }}>
            {/* SCORE DIAL */}
            <div className="at-card at-card-warm" style={{
              display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
              padding: "32px 22px", position: "relative", overflow: "hidden", minHeight: 360,
            }}>
              <div style={{ position: "absolute", top: 18, left: 22 }}><AtelierSprig size={16} /></div>
              <div className="at-card-eyebrow" style={{ alignSelf: "flex-start" }}>OVERALL</div>

              <div style={{ position: "relative", width: 240, height: 240, marginTop: 4 }}>
                <svg viewBox="0 0 200 200" width="240" height="240">
                  <defs>
                    <linearGradient id="at-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="oklch(0.65 0.16 35)" />
                      <stop offset="100%" stopColor="oklch(0.50 0.18 25)" />
                    </linearGradient>
                    <filter id="at-glow"><feGaussianBlur stdDeviation="3" /></filter>
                  </defs>
                  <circle cx="100" cy="100" r="84" fill="none" stroke="oklch(0.92 0.012 75)" strokeWidth="12" />
                  <circle cx="100" cy="100" r="84" fill="none"
                    stroke="url(#at-grad)" strokeWidth="12" strokeLinecap="round"
                    strokeDasharray={`${dash} ${C}`}
                    transform="rotate(-90 100 100)"
                    filter="url(#at-glow)" />
                </svg>
                <div style={{
                  position: "absolute", inset: 0,
                  display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                  fontFamily: "var(--serif)",
                }}>
                  <div style={{
                    fontSize: 96, lineHeight: 1, fontWeight: 400, letterSpacing: "-0.04em",
                    fontVariantNumeric: "tabular-nums",
                  }}>{score}</div>
                  <div style={{
                    fontSize: 26, fontStyle: "italic", color: "var(--terra)",
                    marginTop: 4,
                  }}>{grade}</div>
                </div>
              </div>

              <div style={{ marginTop: 12, fontSize: 13, color: "var(--ink-2)", textAlign: "center" }}>
                较上一版 <strong style={{ color: "var(--sage)" }}>+ 12 分</strong>
                <span className="at-mute"> · 团队均分 76</span>
              </div>
            </div>

            {/* BREAKDOWN */}
            <div className="at-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="at-card-eyebrow">BREAKDOWN · 严重度</div>
              {[
                { k: "高危", v: 12, w: "36%", cls: "high" },
                { k: "中等", v: 23, w: "68%", cls: "mid" },
                { k: "轻微", v: 18, w: "54%", cls: "low" },
              ].map((s) => (
                <div key={s.k} style={{ display: "grid", gridTemplateColumns: "60px 1fr 50px", gap: 12, alignItems: "center" }}>
                  <span style={{ fontSize: 13.5, color: "var(--ink-2)", fontWeight: 500 }}>{s.k}</span>
                  <span style={{
                    height: 10, borderRadius: 99,
                    background: "oklch(0.93 0.01 280)",
                    overflow: "hidden",
                    boxShadow: "inset 0 1px 2px oklch(0.20 0.04 280 / 0.06)",
                  }}>
                    <span style={{
                      display: "block", height: "100%", borderRadius: 99,
                      width: s.w,
                      background:
                        s.cls === "high" ? "linear-gradient(90deg, var(--terra), oklch(0.62 0.14 38))"
                        : s.cls === "mid" ? "linear-gradient(90deg, oklch(0.72 0.14 80), oklch(0.78 0.12 70))"
                        : "linear-gradient(90deg, var(--sage), oklch(0.58 0.07 175))",
                    }} />
                  </span>
                  <span style={{
                    textAlign: "right", fontFamily: "var(--serif)", fontSize: 22,
                    fontVariantNumeric: "tabular-nums",
                  }}>{s.v}</span>
                </div>
              ))}
              <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "8px 0 6px" }} />
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                <span><b style={{ fontFamily: "var(--serif)", fontSize: 18 }}>53</b> 项 · 字数 8 712</span>
                <span className="at-mono at-mute">D0 → D7 / 8 detectors</span>
              </div>
            </div>

            {/* META */}
            <div className="at-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="at-card-eyebrow">FILE · 受审稿件</div>
              <div style={{ fontFamily: "var(--serif)", fontSize: 22, lineHeight: 1.3 }}>
                扬子石化-数字化工厂总体方案-v3.docx
              </div>
              <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "8px 0 6px" }} />
              {[
                ["SUBMITTED", "14:32 today"],
                ["EDITOR", "周剑辉 · Senior PM"],
                ["VERSION", "v3 · 第 4 次提交"],
                ["CLIENT", "扬子石化集团"],
              ].map(([k, v]) => (
                <div key={k} style={{ display: "grid", gridTemplateColumns: "100px 1fr", gap: 10, fontSize: 13, alignItems: "baseline" }}>
                  <span className="at-mono at-mute" style={{ fontSize: 10.5, letterSpacing: "0.18em", textTransform: "uppercase" }}>{k}</span>
                  <span>{v}</span>
                </div>
              ))}
              <div style={{ display: "flex", gap: 10, marginTop: "auto", paddingTop: 14 }}>
                <button className="at-btn">下载报告</button>
                <button className="at-btn at-btn-solid">挂方案 <span className="at-btn-arrow">→</span></button>
              </div>
            </div>
          </section>

          {/* deckle */}
          <div className="at-deckle"><span className="at-deckle-ico">✦</span></div>

          {/* concerns */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 24 }}>
            <h2 className="at-h2"><em>三处</em> 最值得回去的笔触</h2>
            <Link href="#" style={{ color: "var(--terra)", fontFamily: "var(--mono)", fontSize: 12, textDecoration: "none" }}>
              查看全部 53 →
            </Link>
          </div>

          {[
            {
              tag: "高危", cls: "high", loc: "§3.2 · L. 142",
              quote: "「系统应支持<u>海量数据</u>的实时分析,延迟<u>尽可能低</u>。」",
              text: "「海量」与「尽可能低」皆非可验收口径。研发拿到此句无法判断 SLA;客户验收时双方各执一词。",
              fix: "单日 ≥ 1.2 亿条记录入库,P99 查询延迟 ≤ 800 ms (按 §附录 B 测试集)。",
            },
            {
              tag: "中等", cls: "mid", loc: "§4.1 · L. 287",
              quote: "「与现有 OA / ERP / MES <u>无缝对接</u>。」",
              text: "「无缝」是营销话术,不是工程口径。三个系统的接口形态、字段映射、对账方式不同。",
              fix: "OA SAML SSO + 工单 webhook;ERP REST 双向 (字段映射见附表);MES OPC-UA 单向只读。",
            },
            {
              tag: "轻微", cls: "low", loc: "§2.4 · L. 88",
              quote: "「<u>相关人员</u>可通过本系统查看…」",
              text: "角色未列举。售前可保留;研发评估时建议在 §附录 A 列具体角色。",
              fix: null as string | null,
            },
          ].map((c, i) => (
            <article key={i} className="at-card" style={{
              display: "grid", gridTemplateColumns: "180px 1fr",
              gap: 28, padding: "24px 28px", marginBottom: 12,
              alignItems: "start",
            }}>
              <aside style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 4 }}>
                <span className={`at-tag at-tag-${c.cls}`}>{c.tag}</span>
                <span className="at-mono at-mute" style={{ fontSize: 11.5 }}>{c.loc}</span>
              </aside>
              <div>
                <p style={{
                  fontFamily: "var(--serif)", fontSize: 22, lineHeight: 1.45,
                  margin: "0 0 12px",
                  borderLeft: "3px solid var(--ink)", paddingLeft: 14,
                }} dangerouslySetInnerHTML={{
                  __html: c.quote.replace(/<u>/g, '<u style="text-decoration:none;background:linear-gradient(180deg,transparent 60%,oklch(0.92 0.18 95 / 0.7) 60%);padding:0 2px;">'),
                }} />
                <p style={{ fontSize: 14.5, lineHeight: 1.65, color: "var(--ink-2)", margin: "0 0 14px", maxWidth: 720 }}>
                  {c.text}
                </p>
                {c.fix && (
                  <div style={{
                    display: "flex", gap: 14, alignItems: "baseline",
                    background: "var(--terra-soft)",
                    border: "1px solid oklch(0.86 0.06 30)",
                    borderRadius: 14, padding: "12px 16px",
                    fontSize: 14, lineHeight: 1.6,
                  }}>
                    <span style={{
                      fontFamily: "var(--mono)", fontSize: 10,
                      letterSpacing: "0.22em", color: "var(--terra)", fontWeight: 700,
                      whiteSpace: "nowrap",
                    }}>改写建议</span>
                    <span>{c.fix}</span>
                  </div>
                )}
              </div>
            </article>
          ))}

          {/* CTA */}
          <div className="at-deckle" style={{ marginTop: 48, marginBottom: 32 }}>
            <AtelierSprig size={22} />
          </div>

          <section style={{
            display: "flex", justifyContent: "space-between", alignItems: "end", gap: 48,
            padding: "32px 40px",
            background: "linear-gradient(180deg, oklch(1 0 0 / 0.6), oklch(0.96 0.04 60 / 0.5))",
            border: "1px solid var(--line)", borderRadius: 28,
          }}>
            <div>
              <div className="at-eyebrow"><span className="at-eyebrow-rule" /><span>NEXT</span></div>
              <h3 style={{
                fontFamily: "var(--serif)", fontSize: 44,
                fontWeight: 400, lineHeight: 1.05, letterSpacing: "-0.02em",
                margin: "10px 0 6px",
              }}>
                <em>把这一稿改完,</em>再交一份。
              </h3>
              <p className="at-mute" style={{ margin: 0, fontSize: 13.5 }}>.docx · 上限 10 MB · 通常 30 秒完成审阅</p>
            </div>
            <Link href="#" className="at-btn at-btn-solid" style={{ padding: "16px 26px" }}>
              提交新版本 <span className="at-btn-arrow">→</span>
            </Link>
          </section>
        </main>

        <footer className="at-foot">
          <span>doc-scorer · the atelier</span>
          <span className="at-foot-c"><em>「教官读你的稿,不替你写完它。」</em></span>
          <span>scorecard 047</span>
        </footer>
      </div>
    </>
  );
}
