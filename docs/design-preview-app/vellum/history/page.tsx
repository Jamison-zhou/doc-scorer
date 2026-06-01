/**
 * Vellum · 历史 — 编号目录 (双栏, 编号脚注式)
 */

import Link from "next/link";
import { vellumCss, VellumSeal } from "../sharedCss";

export const metadata = { title: "Vellum · History — doc-scorer" };

const ROWS = [
  ["c8x9k2","扬子石化-数字化工厂总体方案-v3.docx","ok",12,23,18,47,"D+","v3 of 4","今天 14:32"],
  ["c8w2m4","中信银行-反洗钱风控平台-需求规格书.docx","ok",3,11,22,71,"B-","v1","今天 11:14"],
  ["c8w1q9","某中央企业-财务共享中心-总体方案.docx","ok",6,18,20,62,"C","v2 of 2","今天 09:48"],
  ["c8w0p3","华润集团-数据中台一期-技术需求.docx","fail",0,0,0,0,"—","—","昨天 21:11"],
  ["c8v9z1","国家电网-巡检无人机系统-需求规格.docx","ok",1,4,16,84,"A-","v1","昨天 16:30"],
  ["c8v8r7","某省级公安-情指勤一体化平台-V2.docx","ok",8,19,24,55,"C+","v2 of 3","昨天 14:55"],
  ["c8v7n2","南方电网-虚拟电厂调度-总体方案-v1.2.docx","ok",2,9,14,78,"B+","v1","2 d"],
  ["c8v6m8","某市公积金中心-业务受理系统-需求文档.docx","ok",15,31,29,32,"E","v1","2 d"],
  ["c8v5k1","中粮集团-供应链协同平台-总体方案.docx","ok",0,6,18,87,"A","v1","2 d"],
  ["c8v4j2","某保险公司-理赔风控平台-需求规格.docx","ok",4,12,21,69,"B-","v1","3 d"],
  ["c8v3p1","三峡集团-水电站智能巡检-需求规格-V2.docx","ok",6,16,19,64,"C+","v2 of 2","3 d"],
  ["c8v2q5","某城商行-数字员工平台-总体方案.docx","ok",9,20,25,50,"D","v1","3 d"],
] as const;

export default function VellumHistory() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: vellumCss }} />
      <div className="vl-root">
        <header className="vl-mast">
          <div className="vl-mast-rail">
            <Link href="/design-preview" className="vl-mast-back">← 返回方向选择</Link>
            <span>VOL. 04 · ISSUE 12</span>
            <span className="vl-mast-tag">CHAPTER 3 · ARCHIVE</span>
            <span>n = 142</span>
          </div>
          <div className="vl-mast-row">
            <div className="vl-mast-brand">
              <span className="vl-mast-monogram">D.S.</span>
              <span className="vl-mast-name">doc-scorer</span>
              <span className="vl-mast-section">— ARCHIVE OF SUBMISSIONS</span>
            </div>
            <div className="vl-mast-meta">
              <span>本年累计 142</span>
            </div>
          </div>
        </header>

        <main className="vl-main">
          <span className="vl-eyebrow">
            <span className="vl-eyebrow-num">SECTION III</span>
            <span>ARCHIVE &middot; 档案目录</span>
          </span>

          <h1 className="vl-h1">
            <em>过往</em> 一百四十二份稿,<br />都还在抽屉里。
          </h1>

          <div className="vl-grid">
            <div>
              {/* spotlight */}
              <section className="vl-box vl-box-pale" style={{
                display: "grid", gridTemplateColumns: "auto 1fr auto",
                gap: 32, alignItems: "center", padding: "26px 32px",
                marginBottom: 18,
              }}>
                <VellumSeal size={64} char="审" />
                <div>
                  <div className="vl-mono vl-mute" style={{ fontSize: 10, letterSpacing: "0.20em", textTransform: "uppercase", marginBottom: 4 }}>LATEST &middot; 最新一篇</div>
                  <div style={{ fontFamily: "var(--serif)", fontSize: 26, lineHeight: 1.3 }}>扬子石化-数字化工厂总体方案-v3</div>
                  <div className="vl-mono vl-mute" style={{ fontSize: 11.5, marginTop: 4, letterSpacing: "0.06em" }}>
                    今天 14:32 · v3 of 4 · +12 vs prev · 团队均分 76
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontFamily: "var(--serif)", fontSize: 64, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>47</div>
                  <em style={{ fontSize: 20, color: "var(--oxford)" }}>D+</em>
                </div>
              </section>

              {/* filter */}
              <section style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 14, flexWrap: "wrap" }}>
                {[["全部 142", true], ["已完成 127", false], ["排队 3", false], ["失败 12", false], ["已挂方案 84", false]].map(([lbl, active]) => (
                  <button key={lbl as string} className={`vl-btn ${active ? "vl-btn-active" : ""}`} style={{ padding: "7px 14px", fontSize: 10.5 }}>{lbl}</button>
                ))}
                <div style={{ flex: 1 }} />
                <input className="vl-input" placeholder="搜索文件名 / 项目 / runId…" style={{ flexBasis: 260 }} />
              </section>

              <table className="vl-tbl">
                <thead>
                  <tr>
                    <th style={{ width: 36 }}>№</th>
                    <th>RUN ID</th>
                    <th>文件</th>
                    <th>状态</th>
                    <th className="vl-r">高 / 中 / 轻</th>
                    <th className="vl-r">分数</th>
                    <th>版本</th>
                    <th className="vl-r">提交</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {ROWS.map((r, i) => (
                    <tr key={r[0]}>
                      <td style={{
                        fontFamily: "var(--serif)", fontStyle: "italic",
                        color: "var(--vermilion)", fontSize: 16,
                      }}>{i + 1}.</td>
                      <td className="vl-mono vl-mute" style={{ fontSize: 11.5 }}>{r[0]}</td>
                      <td>{r[1]}</td>
                      <td>
                        <span className={`vl-tag ${r[2] === "ok" ? "vl-tag-ok" : "vl-tag-fail"}`}>
                          {r[2] === "ok" ? "已完成" : "失败"}
                        </span>
                      </td>
                      <td className="vl-r vl-mono">
                        {r[2] === "ok" ? <><span style={{ color: "var(--vermilion)" }}>{r[3]}</span> / {r[4]} / <span className="vl-mute">{r[5]}</span></> : "—"}
                      </td>
                      <td className="vl-r">
                        {r[2] === "ok" ? (
                          <>
                            <span style={{ fontFamily: "var(--serif)", fontSize: 20 }}>{r[6]}</span>
                            <em style={{ color: "var(--oxford)", fontSize: 13, marginLeft: 6 }}>{r[7]}</em>
                          </>
                        ) : "—"}
                      </td>
                      <td className="vl-mono vl-mute" style={{ fontSize: 11.5 }}>{r[8]}</td>
                      <td className="vl-r vl-mono vl-mute" style={{ fontSize: 11.5 }}>{r[9]}</td>
                      <td className="vl-r"><a href="#" className="vl-tbl-link">→</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16, fontFamily: "var(--mono)", fontSize: 11, color: "var(--ink-3)" }}>
                <span>FOLIO 1 / 12</span>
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
                <span className="vl-margin-num">[1]</span>
                所有提交按 <em>created_at</em> 倒序;同一份文件的多次提交视为不同版本 (v1 / v2 / …)。
              </div>
              <div className="vl-margin-note">
                <span className="vl-margin-num">[2]</span>
                <em>已挂方案</em> 84 篇 — 占已完成 127 中的 66%。这是用力可挽回的部分。
              </div>
              <div className="vl-margin-note">
                <span className="vl-margin-num">[3]</span>
                <em>失败</em> 12 篇:11 篇 LLM_TIMEOUT,1 篇 PARSE_FAIL。可联系 admin 查 runlog。
              </div>
              <div className="vl-margin-note" style={{ marginTop: 28 }}>
                <span className="vl-margin-num">∗</span>
                软删的文件不在此列示。如需恢复,请走 admin / runlogs。
              </div>
            </aside>
          </div>
        </main>

        <footer className="vl-foot">
          <span>doc-scorer · archive · folio 142</span>
          <span className="vl-foot-c"><em>「旧稿不旧,只是别在那儿了。」</em></span>
          <span>vol. 04 · issue 12</span>
        </footer>
      </div>
    </>
  );
}
