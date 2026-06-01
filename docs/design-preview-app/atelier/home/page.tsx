/**
 * Atelier · 首页 — 设计室入口 (玻璃感上传 + 衬线问候 + 历史)
 */

import Link from "next/link";
import { atelierCss, AtelierSprig } from "../sharedCss";

export const metadata = { title: "Atelier · Home — doc-scorer" };

const RECENT = [
  { name: "扬子石化-数字化工厂总体方案-v3.docx", at: "2 m", h: 12, m: 23, l: 18, score: "47", grade: "D+", st: "ok" },
  { name: "中信银行-反洗钱风控平台-需求规格书.docx", at: "1 h", h: 3, m: 11, l: 22, score: "71", grade: "B-", st: "ok" },
  { name: "国家电网-巡检无人机系统-需求规格.docx", at: "今早", h: 1, m: 4, l: 16, score: "84", grade: "A-", st: "ok" },
  { name: "华润集团-数据中台一期-技术需求.docx", at: "5 h", st: "fail" as const },
  { name: "南方电网-虚拟电厂调度-总体方案-v1.2.docx", at: "昨天", h: 2, m: 9, l: 14, score: "78", grade: "B+", st: "ok" },
] as const;

export default function AtelierHome() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: atelierCss }} />
      <div className="at-root">
        <header className="at-nav">
          <div className="at-nav-l">
            <Link href="/design-preview" className="at-back">←</Link>
            <span className="at-brand">
              <span className="at-brand-mark">✦</span>
              doc-scorer
            </span>
            <span className="at-nav-sep">/</span>
            <span className="at-nav-section"><em>The Atelier</em></span>
          </div>
          <div className="at-nav-r">
            <span className="at-pill">今日 12 / ∞</span>
            <span className="at-avatar">周</span>
          </div>
        </header>

        <main className="at-main">
          <div className="at-eyebrow">
            <span className="at-eyebrow-rule" />
            <span>SUBMISSIONS DESK</span>
            <span className="at-mute" style={{ color: "var(--ink-4)", letterSpacing: 0, fontWeight: 400 }}>·</span>
            <span className="at-mono" style={{ color: "var(--ink-3)" }}>2026 · 05 · 05 · evening</span>
          </div>

          <h1 className="at-h1">
            晚上好,<em>周剑辉。</em><br />
            把今天的稿子,<em>放进抽屉。</em>
          </h1>

          {/* upload + KPI */}
          <section style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 16 }}>
            <div className="at-card at-card-warm" style={{
              padding: "44px 44px",
              minHeight: 280,
              display: "flex", flexDirection: "column", justifyContent: "space-between",
              gap: 16,
              position: "relative", overflow: "hidden",
            }}>
              {/* sprig stamp top right */}
              <div style={{ position: "absolute", top: 22, right: 26, opacity: 0.85 }}>
                <AtelierSprig size={20} />
              </div>

              <div>
                <div className="at-card-eyebrow">DROP &middot; .docx · ≤ 10 MB</div>
                <div style={{
                  fontFamily: "var(--serif)", fontSize: 56, lineHeight: 1.05,
                  letterSpacing: "-0.025em", fontWeight: 400,
                  marginTop: 14,
                  fontVariationSettings: '"opsz" 144, "SOFT" 50',
                }}>
                  <em style={{ color: "var(--terra)" }}>慢一点。</em><br />
                  让稿子先安静下来。
                </div>
                <p style={{
                  fontSize: 14.5, color: "var(--ink-2)", margin: "16px 0 0",
                  maxWidth: 460, lineHeight: 1.65,
                }}>
                  平均 30 秒批阅完毕。原文位置 + 原文引用 + 改写建议,逐条标注。
                </p>
              </div>

              <div style={{ display: "flex", gap: 10 }}>
                <button className="at-btn at-btn-solid">
                  选择文件 <span className="at-btn-arrow">→</span>
                </button>
                <button className="at-btn">或拖入此处</button>
              </div>
            </div>

            <div className="at-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="at-card-eyebrow">QUOTA · 配额</div>
              <div style={{
                fontFamily: "var(--serif)", fontSize: 96, lineHeight: 1,
                fontWeight: 400, letterSpacing: "-0.04em",
                color: "var(--sage)", fontStyle: "italic",
                marginTop: 4,
              }}>∞</div>
              <div className="at-mute" style={{ fontSize: 13 }}>无上限 · pm 角色</div>
              <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "10px 0 6px" }} />
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                <span className="at-mute">今日已用</span>
                <span className="at-mono"><b>12</b></span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                <span className="at-mute">7 日均量</span>
                <span className="at-mono">8.4</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                <span className="at-mute">月累计</span>
                <span className="at-mono">184</span>
              </div>
            </div>
          </section>

          {/* deckle separator */}
          <div className="at-deckle">
            <span className="at-deckle-ico">✦</span>
          </div>

          {/* recent */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 22 }}>
            <h2 className="at-h2"><em>最近</em> 五份稿子</h2>
            <Link href="/design-preview/atelier/history" style={{
              color: "var(--terra)", fontFamily: "var(--mono)", fontSize: 12,
              textDecoration: "none", letterSpacing: "0.04em",
            }}>
              查看全部 142 →
            </Link>
          </div>

          <div className="at-card" style={{ padding: 0, overflow: "hidden" }}>
            <table className="at-tbl">
              <thead>
                <tr>
                  <th>状态</th>
                  <th>文件</th>
                  <th className="at-r">高 / 中 / 轻</th>
                  <th className="at-r">分数</th>
                  <th className="at-r">提交</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {RECENT.map((r, i) => (
                  <tr key={i}>
                    <td>
                      <span className={`at-tag ${r.st === "ok" ? "at-tag-ok" : "at-tag-fail"}`}>
                        {r.st === "ok" ? "已完成" : "失败"}
                      </span>
                    </td>
                    <td style={{ fontSize: 14.5 }}>{r.name}</td>
                    <td className="at-r at-mono">
                      {r.st === "ok" ? <><span style={{ color: "var(--terra)" }}>{r.h}</span> / <span>{r.m}</span> / <span className="at-mute">{r.l}</span></> : "—"}
                    </td>
                    <td className="at-r">
                      {r.st === "ok" ? (
                        <>
                          <span style={{ fontFamily: "var(--serif)", fontSize: 22 }}>{r.score}</span>
                          <span className="at-mute" style={{ fontSize: 12 }}> / </span>
                          <em style={{ color: "var(--terra)", fontSize: 16 }}>{r.grade}</em>
                        </>
                      ) : "—"}
                    </td>
                    <td className="at-r at-mono at-mute">{r.at}</td>
                    <td className="at-r"><a href="#" className="at-tbl-link">→</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </main>

        <footer className="at-foot">
          <span>doc-scorer · the atelier</span>
          <span className="at-foot-c"><em>「慢的是手,不是判断。」</em></span>
          <span>colophon · 001</span>
        </footer>
      </div>
    </>
  );
}
