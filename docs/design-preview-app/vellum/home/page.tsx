/**
 * Vellum · 首页 — 笔记本入口 (主 + 边注栏)
 */

import Link from "next/link";
import { vellumCss, VellumSeal, VellumFn } from "../sharedCss";

export const metadata = { title: "Vellum · Home — doc-scorer" };

const RECENT = [
  { name: "扬子石化-数字化工厂总体方案-v3.docx", at: "2 m", h: 12, m: 23, l: 18, score: "47", grade: "D+", st: "ok" },
  { name: "中信银行-反洗钱风控平台-需求规格书.docx", at: "1 h", h: 3, m: 11, l: 22, score: "71", grade: "B-", st: "ok" },
  { name: "国家电网-巡检无人机系统-需求规格.docx", at: "今早", h: 1, m: 4, l: 16, score: "84", grade: "A-", st: "ok" },
  { name: "华润集团-数据中台一期-技术需求.docx", at: "5 h", st: "fail" as const },
  { name: "南方电网-虚拟电厂调度-总体方案-v1.2.docx", at: "昨天", h: 2, m: 9, l: 14, score: "78", grade: "B+", st: "ok" },
] as const;

export default function VellumHome() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: vellumCss }} />
      <div className="vl-root">
        <header className="vl-mast">
          <div className="vl-mast-rail">
            <Link href="/design-preview" className="vl-mast-back">← 返回方向选择</Link>
            <span>VOL. 04 · ISSUE 12</span>
            <span className="vl-mast-tag">CHAPTER 1 · SUBMISSIONS</span>
            <span>2026 · 05 · 05</span>
          </div>
          <div className="vl-mast-row">
            <div className="vl-mast-brand">
              <span className="vl-mast-monogram">D.S.</span>
              <span className="vl-mast-name">doc-scorer</span>
              <span className="vl-mast-section">— A REQUIREMENTS DOC REVIEW JOURNAL</span>
            </div>
            <div className="vl-mast-meta">
              <span>今日 12 / ∞</span>
              <span style={{
                width: 32, height: 32, borderRadius: 4,
                background: "var(--ink)", color: "var(--paper)",
                display: "inline-grid", placeItems: "center",
                fontFamily: "var(--serif)", fontStyle: "italic", fontSize: 14,
                letterSpacing: 0,
              }}>周</span>
            </div>
          </div>
        </header>

        <main className="vl-main">
          <span className="vl-eyebrow">
            <span className="vl-eyebrow-num">№ 01</span>
            <span>SUBMISSIONS DESK</span>
          </span>

          <h1 className="vl-h1">
            晚上好,周剑辉。<br />
            把<em>今天的稿</em>,放进抽屉<VellumFn n={1} />。
          </h1>

          <div className="vl-grid">
            {/* 主栏 */}
            <div>
              <section className="vl-box vl-box-pale" style={{
                padding: "36px 36px",
                display: "grid", gridTemplateColumns: "auto 1fr",
                gap: 32, alignItems: "center", minHeight: 220,
              }}>
                <VellumSeal size={88} char="℞" />
                <div>
                  <div className="vl-mono vl-mute" style={{ fontSize: 10.5, letterSpacing: "0.20em", textTransform: "uppercase", marginBottom: 8 }}>
                    DROP &middot; .docx · ≤ 10 MB
                  </div>
                  <div style={{
                    fontFamily: "var(--serif)", fontSize: 38, lineHeight: 1.15,
                    letterSpacing: "-0.02em", fontWeight: 400,
                  }}>
                    把稿放在桌上,<br />
                    <em style={{ color: "var(--oxford)" }}>30 秒后取批注。</em>
                  </div>
                  <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                    <button className="vl-btn vl-btn-solid">[ 选择文件 ]</button>
                    <button className="vl-btn">或拖入</button>
                  </div>
                </div>
              </section>

              <hr className="vl-rule" />

              {/* recent */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 18 }}>
                <span className="vl-eyebrow">
                  <span className="vl-eyebrow-num">№ 02</span>
                  <span>RECENT &middot; 最近五份</span>
                </span>
                <Link href="/design-preview/vellum/history" style={{
                  color: "var(--oxford)", fontFamily: "var(--mono)", fontSize: 11,
                  textDecoration: "none", letterSpacing: "0.10em",
                }}>查看全部 142 →</Link>
              </div>

              <table className="vl-tbl">
                <thead>
                  <tr>
                    <th>状态</th>
                    <th>文件</th>
                    <th className="vl-r">高 / 中 / 轻</th>
                    <th className="vl-r">分数</th>
                    <th className="vl-r">提交</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {RECENT.map((r, i) => (
                    <tr key={i}>
                      <td>
                        <span className={`vl-tag ${r.st === "ok" ? "vl-tag-ok" : "vl-tag-fail"}`}>
                          {r.st === "ok" ? "已完成" : "失败"}
                        </span>
                      </td>
                      <td>{r.name}</td>
                      <td className="vl-r vl-mono">
                        {r.st === "ok" ? <><span style={{ color: "var(--vermilion)" }}>{r.h}</span> / <span>{r.m}</span> / <span className="vl-mute">{r.l}</span></> : "—"}
                      </td>
                      <td className="vl-r">
                        {r.st === "ok" ? (
                          <>
                            <span style={{ fontFamily: "var(--serif)", fontSize: 22 }}>{r.score}</span>
                            <em style={{ color: "var(--oxford)", fontSize: 14, marginLeft: 6 }}>{r.grade}</em>
                          </>
                        ) : "—"}
                      </td>
                      <td className="vl-r vl-mono vl-mute">{r.at}</td>
                      <td className="vl-r"><a href="#" className="vl-tbl-link">→</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 边注栏 */}
            <aside className="vl-margin">
              <div className="vl-margin-note">
                <span className="vl-margin-num">[1]</span>
                <em>「抽屉」</em>是这个工具内部的代号 —— 一切提交,都先在这里安静地停一停,
                再把批注递回来。
              </div>
              <div className="vl-margin-note">
                <span className="vl-margin-num">[2]</span>
                配额:售前默认 20 / 日,产品 / 总监 / 管理员均无上限。
              </div>
              <div className="vl-margin-note">
                <span className="vl-margin-num">[3]</span>
                平均处理时间 31 秒,P99 62 秒。LLM token 速率限制于 60 / min。
              </div>
              <div className="vl-margin-note" style={{ marginTop: 28 }}>
                <span className="vl-margin-num">∗</span>
                <em>本期编辑值班:</em> 周剑辉 (Senior PM)
              </div>
              <div className="vl-margin-note">
                <span className="vl-margin-num">∗</span>
                <em>下期截稿:</em> 2026 · 05 · 12
              </div>
            </aside>
          </div>
        </main>

        <footer className="vl-foot">
          <span>doc-scorer · journal of doc review · vol. 04</span>
          <span className="vl-foot-c"><em>「慢的是手,不是判断。」</em></span>
          <span>folio 001</span>
        </footer>
      </div>
    </>
  );
}
