/**
 * Atelier · 历史 — 档案室 (混合表格 + 卡片精选)
 */

import Link from "next/link";
import { atelierCss, AtelierSprig } from "../sharedCss";

export const metadata = { title: "Atelier · History — doc-scorer" };

const SPOTLIGHT = {
  name: "扬子石化-数字化工厂总体方案",
  v: "v3 · 4th submit", at: "今天 14:32",
  score: 47, grade: "D+",
  delta: "+12 vs prev",
  h: 12, m: 23, l: 18,
};

const ROWS = [
  ["c8w2m4","中信银行-反洗钱风控平台-需求规格书.docx","ok",3,11,22,71,"B-","v1","1 h"],
  ["c8w1q9","某中央企业-财务共享中心-总体方案.docx","ok",6,18,20,62,"C","v2 of 2","4 h"],
  ["c8w0p3","华润集团-数据中台一期-技术需求.docx","fail",0,0,0,0,"—","—","5 h"],
  ["c8v9z1","国家电网-巡检无人机系统-需求规格.docx","ok",1,4,16,84,"A-","v1","7 h"],
  ["c8v8r7","某省级公安-情指勤一体化平台-V2.docx","ok",8,19,24,55,"C+","v2 of 3","昨天"],
  ["c8v7n2","南方电网-虚拟电厂调度-总体方案-v1.2.docx","ok",2,9,14,78,"B+","v1","昨天"],
  ["c8v6m8","某市公积金中心-业务受理系统-需求文档.docx","ok",15,31,29,32,"E","v1","2 d"],
  ["c8v5k1","中粮集团-供应链协同平台-总体方案.docx","ok",0,6,18,87,"A","v1","2 d"],
  ["c8v4j2","某保险公司-理赔风控平台-需求规格.docx","ok",4,12,21,69,"B-","v1","2 d"],
  ["c8v3p1","三峡集团-水电站智能巡检-需求规格-V2.docx","ok",6,16,19,64,"C+","v2 of 2","3 d"],
  ["c8v2q5","某城商行-数字员工平台-总体方案.docx","ok",9,20,25,50,"D","v1","3 d"],
] as const;

export default function AtelierHistory() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: atelierCss }} />
      <div className="at-root">
        <header className="at-nav">
          <div className="at-nav-l">
            <Link href="/design-preview" className="at-back">←</Link>
            <span className="at-brand"><span className="at-brand-mark">✦</span> doc-scorer</span>
            <span className="at-nav-sep">/</span>
            <span className="at-nav-section"><em>Archive</em></span>
          </div>
          <div className="at-nav-r">
            <span className="at-pill">142 篇</span>
            <span className="at-avatar">周</span>
          </div>
        </header>

        <main className="at-main">
          <div className="at-eyebrow">
            <span className="at-eyebrow-rule" />
            <span>ARCHIVE &middot; 档案室</span>
          </div>
          <h1 className="at-h1">
            <em>过往</em> 一百四十二份稿,<br />都还在抽屉里。
          </h1>

          {/* Spotlight: latest */}
          <section className="at-card at-card-warm" style={{
            display: "grid", gridTemplateColumns: "auto 1fr auto",
            gap: 32, alignItems: "center",
            padding: "28px 32px", marginBottom: 22,
            position: "relative", overflow: "hidden",
          }}>
            <div style={{ position: "absolute", top: 18, right: 26 }}><AtelierSprig size={18} /></div>
            <div>
              <div className="at-card-eyebrow">最新一篇 · LATEST</div>
              <div style={{ fontFamily: "var(--serif)", fontSize: 88, lineHeight: 1, letterSpacing: "-0.04em", marginTop: 8, fontVariantNumeric: "tabular-nums" }}>
                {SPOTLIGHT.score}
                <em style={{ fontSize: 32, color: "var(--terra)", marginLeft: 10 }}>{SPOTLIGHT.grade}</em>
              </div>
              <div className="at-mute" style={{ fontSize: 12.5, fontFamily: "var(--mono)", marginTop: 4 }}>
                {SPOTLIGHT.delta} · 团队均分 76
              </div>
            </div>
            <div>
              <div style={{ fontFamily: "var(--serif)", fontSize: 28, lineHeight: 1.25 }}>{SPOTLIGHT.name}</div>
              <div className="at-mute" style={{ fontSize: 13, marginTop: 6, fontFamily: "var(--mono)" }}>
                {SPOTLIGHT.v} · {SPOTLIGHT.at}
              </div>
              <div style={{ display: "flex", gap: 20, marginTop: 14, fontSize: 13.5 }}>
                <span><span className="at-mute">高危</span> <strong style={{ color: "var(--terra)", fontFamily: "var(--serif)", fontSize: 20 }}>{SPOTLIGHT.h}</strong></span>
                <span><span className="at-mute">中等</span> <strong style={{ fontFamily: "var(--serif)", fontSize: 20 }}>{SPOTLIGHT.m}</strong></span>
                <span><span className="at-mute">轻微</span> <strong style={{ fontFamily: "var(--serif)", fontSize: 20, color: "var(--ink-3)" }}>{SPOTLIGHT.l}</strong></span>
              </div>
            </div>
            <Link href="#" className="at-btn at-btn-solid">
              打开报告 <span className="at-btn-arrow">→</span>
            </Link>
          </section>

          {/* filter */}
          <section style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 22, flexWrap: "wrap" }}>
            {[["全部 142", true], ["已完成 127", false], ["排队 3", false], ["失败 12", false], ["已挂方案 84", false]].map(([lbl, active]) => (
              <button key={lbl as string} className={`at-btn ${active ? "at-btn-active" : ""}`} style={{ padding: "8px 16px", fontSize: 12.5 }}>{lbl}</button>
            ))}
            <div style={{ flex: 1 }} />
            <input className="at-input" placeholder="搜索文件名 / 项目 / runId…" style={{ flexBasis: 280 }} />
          </section>

          {/* table */}
          <div className="at-card" style={{ padding: 0, overflow: "hidden" }}>
            <table className="at-tbl">
              <thead>
                <tr>
                  <th>RUN ID</th>
                  <th>文件</th>
                  <th>状态</th>
                  <th className="at-r">高 / 中 / 轻</th>
                  <th className="at-r">分数</th>
                  <th>版本</th>
                  <th className="at-r">提交</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((r) => (
                  <tr key={r[0]}>
                    <td className="at-mono at-mute" style={{ fontSize: 11.5 }}>{r[0]}</td>
                    <td style={{ fontSize: 14.5 }}>{r[1]}</td>
                    <td>
                      <span className={`at-tag ${r[2] === "ok" ? "at-tag-ok" : "at-tag-fail"}`}>
                        {r[2] === "ok" ? "已完成" : "失败"}
                      </span>
                    </td>
                    <td className="at-r at-mono">
                      {r[2] === "ok"
                        ? <><span style={{ color: "var(--terra)" }}>{r[3]}</span> / {r[4]} / <span className="at-mute">{r[5]}</span></>
                        : "—"}
                    </td>
                    <td className="at-r">
                      {r[2] === "ok" ? (
                        <>
                          <span style={{ fontFamily: "var(--serif)", fontSize: 20 }}>{r[6]}</span>
                          <em style={{ color: "var(--terra)", fontSize: 14, marginLeft: 6 }}>{r[7]}</em>
                        </>
                      ) : "—"}
                    </td>
                    <td className="at-mono at-mute" style={{ fontSize: 11.5 }}>{r[8]}</td>
                    <td className="at-r at-mono at-mute">{r[9]}</td>
                    <td className="at-r"><a href="#" className="at-tbl-link">→</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 28 }}>
            <button className="at-btn" style={{ padding: "8px 16px", fontSize: 12.5 }}>← 上页</button>
            <button className="at-btn at-btn-active" style={{ padding: "8px 14px", fontSize: 12.5 }}>1</button>
            <button className="at-btn" style={{ padding: "8px 14px", fontSize: 12.5 }}>2</button>
            <button className="at-btn" style={{ padding: "8px 14px", fontSize: 12.5 }}>…</button>
            <button className="at-btn" style={{ padding: "8px 16px", fontSize: 12.5 }}>下页 →</button>
          </div>
        </main>

        <footer className="at-foot">
          <span>doc-scorer · the atelier</span>
          <span className="at-foot-c"><em>「旧稿不旧,只是别在那儿了。」</em></span>
          <span>archive · 142</span>
        </footer>
      </div>
    </>
  );
}
