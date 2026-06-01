/**
 * Vellum · 业务端 — 审稿专论 (主稿 + 边注 + 朱印)
 */

import Link from "next/link";
import { vellumCss, VellumSeal, VellumFn } from "../sharedCss";

export const metadata = { title: "Vellum · Business — doc-scorer" };

export default function VellumBusiness() {
  const score = 47, grade = "D+";

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: vellumCss }} />
      <div className="vl-root">
        <header className="vl-mast">
          <div className="vl-mast-rail">
            <Link href="/design-preview" className="vl-mast-back">← 返回方向选择</Link>
            <span>VOL. 04 · ISSUE 12</span>
            <span className="vl-mast-tag">CHAPTER 2 · CRITIQUE</span>
            <span>FOLIO 047</span>
          </div>
          <div className="vl-mast-row">
            <div className="vl-mast-brand">
              <span className="vl-mast-monogram">D.S.</span>
              <span className="vl-mast-name">doc-scorer</span>
              <span className="vl-mast-section">— SCORECARD &middot; v3 / 4th submit</span>
            </div>
            <div className="vl-mast-meta">
              <span>2026 · 05 · 05 · 14:32</span>
              <span style={{
                width: 32, height: 32, borderRadius: 4,
                background: "var(--ink)", color: "var(--paper)",
                display: "inline-grid", placeItems: "center",
                fontFamily: "var(--serif)", fontStyle: "italic", fontSize: 14,
              }}>周</span>
            </div>
          </div>
        </header>

        <main className="vl-main">
          <span className="vl-eyebrow">
            <span className="vl-eyebrow-num">SECTION I</span>
            <span>CRITIQUE OF A REQUIREMENTS DRAFT</span>
          </span>

          <h1 className="vl-h1">
            <em>「扬子石化」</em>这一稿,<br />
            问题不在数量,在<em>没有把手</em><VellumFn n={1} />。
          </h1>

          <div className="vl-grid">
            {/* 主栏 */}
            <div>
              {/* score block: 数字 + 朱印同侧 */}
              <section className="vl-box vl-box-pale" style={{
                display: "grid", gridTemplateColumns: "auto 1fr auto",
                gap: 36, alignItems: "center", padding: "32px 36px",
                position: "relative",
              }}>
                <div style={{ textAlign: "center" }}>
                  <div className="vl-mono vl-mute" style={{ fontSize: 10, letterSpacing: "0.20em", textTransform: "uppercase", marginBottom: 4 }}>SCORE</div>
                  <div style={{ fontFamily: "var(--serif)", fontSize: 144, lineHeight: 0.95, letterSpacing: "-0.04em", fontVariantNumeric: "tabular-nums" }}>
                    {score}
                  </div>
                  <div style={{ fontFamily: "var(--mono)", fontSize: 11, color: "var(--ink-3)", letterSpacing: "0.08em" }}>/ 100</div>
                </div>

                <div style={{ borderLeft: "1px solid var(--line)", paddingLeft: 32 }}>
                  <div className="vl-mono vl-mute" style={{ fontSize: 10, letterSpacing: "0.20em", textTransform: "uppercase", marginBottom: 6 }}>GRADE</div>
                  <div style={{
                    fontFamily: "var(--serif)", fontSize: 88, lineHeight: 1,
                    letterSpacing: "-0.04em", color: "var(--oxford)",
                    fontStyle: "italic",
                  }}>{grade}</div>
                  <div style={{
                    marginTop: 14,
                    fontFamily: "var(--serif)", fontStyle: "italic",
                    fontSize: 18, color: "var(--ink-2)", lineHeight: 1.45,
                  }}>onerous, but salvageable.</div>
                  <div className="vl-mono" style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 10, letterSpacing: "0.06em" }}>
                    较上一版 <span style={{ color: "var(--leaf)" }}>+ 12 分</span> &middot; 团队均分 76
                  </div>
                </div>

                <VellumSeal size={84} char="审" />
              </section>

              <hr className="vl-rule-thin" />

              {/* breakdown — 横向数据条 */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
                {[
                  { k: "高危", v: 12, sub: "必返工", color: "var(--vermilion)" },
                  { k: "中等", v: 23, sub: "建议改", color: "var(--oxford)" },
                  { k: "轻微", v: 18, sub: "可保留", color: "var(--ink-3)" },
                ].map((s) => (
                  <div key={s.k} className="vl-box" style={{ padding: "16px 20px" }}>
                    <div className="vl-mono vl-mute" style={{ fontSize: 10, letterSpacing: "0.20em", textTransform: "uppercase" }}>{s.k}</div>
                    <div style={{
                      fontFamily: "var(--serif)", fontSize: 56, lineHeight: 1,
                      letterSpacing: "-0.03em", color: s.color, marginTop: 4,
                    }}>{s.v}</div>
                    <div className="vl-mute" style={{ fontSize: 12, fontFamily: "var(--mono)" }}>{s.sub}</div>
                  </div>
                ))}
              </div>

              <hr className="vl-rule" />

              <span className="vl-eyebrow">
                <span className="vl-eyebrow-num">SECTION II</span>
                <span>ANNOTATIONS &middot; 三处批注</span>
              </span>

              {/* annotations — numbered list with margins */}
              {[
                {
                  n: 1,
                  tag: "高危", cls: "high", loc: "§3.2 · L. 142",
                  quote: "「系统应支持<u>海量数据</u>的实时分析,延迟<u>尽可能低</u>。」",
                  text: "「海量」与「尽可能低」皆非可验收口径。研发拿到此句无法判断 SLA;客户验收时双方各执一词。",
                  fix: "单日 ≥ 1.2 亿条记录入库,P99 查询延迟 ≤ 800 ms (按 §附录 B 测试集)。",
                },
                {
                  n: 2,
                  tag: "中等", cls: "mid", loc: "§4.1 · L. 287",
                  quote: "「与现有 OA / ERP / MES <u>无缝对接</u>。」",
                  text: "「无缝」是营销话术,不是工程口径。三系统的接口形态、字段映射、对账方式不同。",
                  fix: "对接清单 §5.3:OA SAML SSO + 工单 webhook;ERP REST 双向;MES OPC-UA 单向只读。",
                },
                {
                  n: 3,
                  tag: "轻微", cls: "low", loc: "§2.4 · L. 88",
                  quote: "「<u>相关人员</u>可通过本系统查看…」",
                  text: "角色未列举。售前可保留;研发评估时建议在 §附录 A 列具体角色。",
                  fix: null as string | null,
                },
              ].map((c) => (
                <article key={c.n} style={{
                  display: "grid", gridTemplateColumns: "44px 1fr",
                  gap: 18, padding: "22px 0",
                  borderTop: c.n === 1 ? "1px solid var(--rule)" : "1px solid var(--line)",
                }}>
                  <div style={{
                    fontFamily: "var(--serif)", fontSize: 36, fontStyle: "italic",
                    color: "var(--vermilion)", lineHeight: 1, paddingTop: 6,
                  }}>{c.n}.</div>
                  <div>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 14, marginBottom: 12 }}>
                      <span className={`vl-tag vl-tag-${c.cls}`}>{c.tag}</span>
                      <span className="vl-mono vl-mute" style={{ fontSize: 11.5 }}>{c.loc}</span>
                    </div>
                    <p style={{
                      fontFamily: "var(--serif)", fontSize: 24, lineHeight: 1.45,
                      margin: "0 0 12px",
                      borderLeft: "2px solid var(--rule)", paddingLeft: 14,
                    }} dangerouslySetInnerHTML={{
                      __html: c.quote.replace(/<u>/g, '<u style="text-decoration:none;background:linear-gradient(180deg,transparent 60%,oklch(0.92 0.12 90 / 0.7) 60%);padding:0 2px;font-style:italic;">'),
                    }} />
                    <p style={{ fontSize: 14.5, lineHeight: 1.65, color: "var(--ink-2)", margin: "0 0 14px", maxWidth: 720 }}>
                      {c.text}
                    </p>
                    {c.fix && (
                      <div style={{
                        display: "flex", gap: 14, alignItems: "baseline",
                        background: "var(--oxford-soft)",
                        border: "1px solid oklch(0.82 0.06 250)",
                        borderRadius: 4, padding: "12px 16px",
                        fontSize: 14, lineHeight: 1.6,
                      }}>
                        <span style={{
                          fontFamily: "var(--mono)", fontSize: 10,
                          letterSpacing: "0.22em", color: "var(--oxford)", fontWeight: 700,
                          whiteSpace: "nowrap", textTransform: "uppercase",
                        }}>建议</span>
                        <span>{c.fix}</span>
                      </div>
                    )}
                  </div>
                </article>
              ))}

              <hr className="vl-rule-double" />

              {/* CTA */}
              <section style={{
                display: "flex", justifyContent: "space-between", alignItems: "end", gap: 32,
                padding: "32px 36px",
                border: "1px solid var(--rule)",
                borderRadius: 4,
                background: "var(--paper-2)",
              }}>
                <div>
                  <span className="vl-eyebrow"><span className="vl-eyebrow-num">NEXT</span></span>
                  <h3 className="vl-h2" style={{ marginTop: 14 }}>
                    <em>把这一稿改完,</em>再交一份。
                  </h3>
                  <p className="vl-mute" style={{ marginTop: 8, fontSize: 13.5, fontFamily: "var(--mono)", letterSpacing: "0.04em" }}>
                    .docx · ≤ 10 MB · 平均 30 秒批阅完毕
                  </p>
                </div>
                <Link href="#" className="vl-btn vl-btn-solid" style={{ padding: "14px 22px" }}>
                  提交新版本 <span className="vl-btn-arrow">→</span>
                </Link>
              </section>
            </div>

            {/* 边注栏 — footnotes */}
            <aside className="vl-margin">
              <div className="vl-margin-note">
                <span className="vl-margin-num">[1]</span>
                <em>「把手」</em>指可验收口径 — 研发能据此写测试,客户能据此验收的具体度量。
                本稿在 §3.2 / §4.1 / §6.5 三处缺失。
              </div>
              <div className="vl-margin-note">
                <span className="vl-margin-num">[2]</span>
                高危 12 项 + 中等 23 项 = 35 项需在下一版处理;轻微 18 项可保留。
              </div>
              <div className="vl-margin-note">
                <span className="vl-margin-num">[3]</span>
                <em>「+ 12 分」</em>vs prev:上一版 35/D-,本版 47/D+。
                趋势良好,下一版目标 62/B。
              </div>
              <div className="vl-margin-note" style={{ marginTop: 28 }}>
                <span className="vl-margin-num">∗</span>
                <em>检测器:</em> D0 全文综述 → D1 数值边界 → D2 集成接口 → D3 假设 → D4 范围
                → D5 风险 → D6 模糊词 → D7 可验收性
              </div>
              <div className="vl-margin-note">
                <span className="vl-margin-num">∗</span>
                <em>工时:</em> 42 秒 · LLM 1.2k tokens
              </div>
            </aside>
          </div>
        </main>

        <footer className="vl-foot">
          <span>doc-scorer · scorecard 047 · vol. 04</span>
          <span className="vl-foot-c"><em>「教官读你的稿,不替你写完它。」</em></span>
          <span>v3 / 4th submit</span>
        </footer>
      </div>
    </>
  );
}
