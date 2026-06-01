"use client";

/**
 * Vellum · 登录 / 注册 — mascot 区严格保留, form 侧用细线方框 + 朱印
 */

import * as React from "react";
import Link from "next/link";
import AnimatedCharacters from "@/components/business/AnimatedCharacters";
import DocCritique from "@/components/business/DocCritique";
import { vellumCss, VellumSeal } from "../sharedCss";

const localCss = `
.vl-auth-shell {
  display: grid; grid-template-columns: 1fr 1fr;
  background: var(--paper);
  border: 1px solid var(--rule);
  border-radius: 4px;
  overflow: hidden;
  min-height: 560px;
  box-shadow: 8px 8px 0 0 oklch(0.18 0.025 230 / 0.05);
}
.vl-auth-shell-r .vl-auth-decor { order: 2; border-left: 1px solid var(--rule); border-right: 0; }
.vl-auth-shell-r .vl-auth-form-pane { order: 1; }

.vl-auth-decor {
  position: relative;
  background:
    repeating-linear-gradient(
      0deg, transparent 0, transparent 27px,
      oklch(0.40 0.12 250 / 0.04) 27px, oklch(0.40 0.12 250 / 0.04) 28px
    ),
    var(--paper-2);
  padding: 36px 36px 28px;
  display: flex; flex-direction: column; justify-content: space-between;
  border-right: 1px solid var(--rule);
}
.vl-auth-decor-top { display: flex; flex-direction: column; gap: 6px; }
.vl-auth-brand-big {
  display: flex; align-items: baseline; gap: 14px;
}
.vl-auth-monogram {
  font-family: var(--serif); font-size: 38px;
  font-weight: 400; font-style: italic;
  color: var(--vermilion); line-height: 1;
}
.vl-auth-brand-name {
  font-family: var(--serif); font-size: 32px;
  font-weight: 400; letter-spacing: -0.02em;
}
.vl-auth-decor-sub {
  font-family: var(--mono); font-size: 11px;
  letter-spacing: 0.20em; color: var(--ink-3);
  text-transform: uppercase;
}
.vl-auth-decor-mid { flex: 1; display: flex; align-items: center; justify-content: center; padding: 18px 0; }
.vl-auth-decor-foot {
  font-family: var(--serif); font-size: 17px;
  color: var(--ink-2); line-height: 1.5;
  font-style: italic;
  border-top: 1px solid var(--line); padding-top: 14px;
}

.vl-auth-form-pane {
  padding: 56px 56px;
  display: flex; flex-direction: column; justify-content: center;
}

.vl-auth-form { display: flex; flex-direction: column; gap: 18px; max-width: 380px; }
.vl-auth-field { display: flex; flex-direction: column; gap: 6px; }
.vl-auth-field-head { display: flex; align-items: baseline; justify-content: space-between; }
.vl-auth-field-k {
  display: flex; align-items: baseline; gap: 8px;
  font-family: var(--mono); font-size: 10.5px;
  letter-spacing: 0.20em; color: var(--ink-2); font-weight: 600;
  text-transform: uppercase;
}
.vl-auth-field-num {
  color: var(--vermilion); font-weight: 700;
}
.vl-auth-field input, .vl-auth-field select {
  font-family: var(--sans); font-size: 15px;
  padding: 10px 0; border: 0;
  border-bottom: 1px solid var(--rule);
  background: transparent;
  color: var(--ink); outline: none;
  transition: all 160ms;
}
.vl-auth-field input::placeholder { color: var(--ink-4); }
.vl-auth-field input:focus, .vl-auth-field select:focus {
  border-bottom-color: var(--oxford);
  border-bottom-width: 2px;
}

.vl-auth-row {
  display: flex; justify-content: space-between; align-items: center;
  font-size: 13px; color: var(--ink-2);
  margin: 4px 0;
}
.vl-auth-row label { display: flex; gap: 8px; align-items: center; }
.vl-auth-row a { color: var(--vermilion); text-decoration: none; font-weight: 500; }
.vl-auth-row a:hover { text-decoration: underline; }

.vl-auth-cta {
  display: inline-flex; align-items: center; justify-content: center; gap: 10px;
  padding: 14px 20px;
  background: var(--ink); color: var(--paper);
  border: 0; border-radius: 3px;
  font-family: var(--mono); font-size: 12px; font-weight: 700;
  letter-spacing: 0.18em; text-transform: uppercase;
  cursor: pointer; transition: all 200ms;
  margin-top: 10px;
}
.vl-auth-cta:hover { background: var(--vermilion); }
.vl-auth-arrow { font-family: var(--serif); font-size: 18px; font-style: italic; letter-spacing: 0; }

.vl-auth-q { text-align: center; font-size: 13.5px; color: var(--ink-2); }
.vl-auth-q a { color: var(--vermilion); text-decoration: none; font-weight: 500; }
.vl-auth-q a:hover { text-decoration: underline; }

@media (max-width: 1080px) {
  .vl-auth-shell, .vl-auth-shell-r { grid-template-columns: 1fr; }
  .vl-auth-shell-r .vl-auth-decor { order: 0; border-left: 0; border-bottom: 1px solid var(--rule); }
  .vl-auth-decor { border-right: 0; border-bottom: 1px solid var(--rule); }
  .vl-auth-form-pane { padding: 36px 28px; }
}
`;

export default function VellumAuth() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: vellumCss + localCss }} />
      <div className="vl-root" style={{ paddingBottom: 80 }}>
        <header className="vl-mast">
          <div className="vl-mast-rail">
            <Link href="/design-preview" className="vl-mast-back">← 返回方向选择</Link>
            <span>VOL. 04 · ISSUE 12</span>
            <span className="vl-mast-tag">CHAPTER 0 · ENTRY</span>
            <span>№ 08 / VELLUM</span>
          </div>
          <div className="vl-mast-row">
            <div className="vl-mast-brand">
              <span className="vl-mast-monogram">D.S.</span>
              <span className="vl-mast-name">doc-scorer</span>
              <span className="vl-mast-section">— AUTH PREVIEW &middot; LOGIN + REGISTER</span>
            </div>
          </div>
        </header>

        <Section eyebrow="SECTION I · SIGN IN" h="欢迎回来。" sub="持已有账号继续上一篇没改完的批注。">
          <Shell decorRight={false}>
            <Decor mode="login" />
            <FormPane>
              <form className="vl-auth-form" onSubmit={(e) => e.preventDefault()}>
                <Field num="A.1" label="账号" placeholder="邮箱或手机号" />
                <Field num="A.2" label="密码" placeholder="至少 8 位" type="password"
                       right={<a href="#">忘记密码 →</a>} />
                <div className="vl-auth-row">
                  <label><input type="checkbox" defaultChecked /> 七日内免登</label>
                </div>
                <button className="vl-auth-cta" type="button">
                  进入 <span className="vl-auth-arrow">→</span>
                </button>
                <div className="vl-auth-q">还没有账号 ? <a href="#">联系管理员开户</a></div>
              </form>
            </FormPane>
          </Shell>
        </Section>

        <hr className="vl-rule-double" style={{ maxWidth: 1280, margin: "56px auto 0" }} />

        <Section eyebrow="SECTION II · REGISTER" h="第一次来。" sub="先在花名册上确认你是谁,再发给你账户。">
          <Shell decorRight={true}>
            <FormPane>
              <form className="vl-auth-form" onSubmit={(e) => e.preventDefault()}>
                <FieldSelect num="B.1" label="部门" options={["请选择部门", "销售部 · 华东大区 · 华东技术", "销售部 · 华南大区 · 华南技术", "产品部 · 标准化中心", "研发部 · 研发管理"]} />
                <Field num="B.2" label="姓名" placeholder="周剑辉"
                       right={<span className="vl-mute" style={{ fontSize: 11.5 }}>必须与花名册一致</span>} />
                <Field num="B.3" label="账号" placeholder="邮箱或手机号" />
                <Field num="B.4" label="密码" placeholder="≥ 8 位 · 含字母与数字" type="password" />
                <button className="vl-auth-cta" type="button">
                  登记入册 <span className="vl-auth-arrow">→</span>
                </button>
                <div className="vl-auth-q">已经在册 ? <a href="#">回到登录</a></div>
              </form>
            </FormPane>
            <Decor mode="register" />
          </Shell>
        </Section>
      </div>
    </>
  );
}

function Section({
  eyebrow, h, sub, children,
}: { eyebrow: string; h: string; sub: string; children: React.ReactNode }) {
  return (
    <section style={{ maxWidth: 1280, margin: "32px auto 0", padding: "0 48px" }}>
      <div style={{ marginBottom: 28 }}>
        <span className="vl-eyebrow">
          <span className="vl-eyebrow-num">{eyebrow.split(" · ")[0]}</span>
          <span>{eyebrow.split(" · ")[1] ?? eyebrow}</span>
        </span>
        <h1 className="vl-h1" style={{ marginTop: 14, marginBottom: 12 }}>{h}</h1>
        <p style={{ fontSize: 16, color: "var(--ink-3)", margin: 0, fontFamily: "var(--serif)", fontStyle: "italic" }}>{sub}</p>
      </div>
      {children}
    </section>
  );
}

function Shell({ decorRight, children }: { decorRight: boolean; children: React.ReactNode }) {
  return <div className={`vl-auth-shell ${decorRight ? "vl-auth-shell-r" : ""}`}>{children}</div>;
}

function Decor({ mode }: { mode: "login" | "register" }) {
  return (
    <div className="vl-auth-decor">
      <div className="vl-auth-decor-top">
        <div className="vl-auth-brand-big">
          <span className="vl-auth-monogram">D.S.</span>
          <span className="vl-auth-brand-name">doc-scorer</span>
        </div>
        <span className="vl-auth-decor-sub">REQUIREMENTS · DOC REVIEW · A JOURNAL</span>
      </div>
      <div className="vl-auth-decor-mid">
        {mode === "register" ? (
          <DocCritique isTyping={false} showPassword={false} passwordLength={0} mode="idle" />
        ) : (
          <AnimatedCharacters isTyping={false} showPassword={false} passwordLength={0} />
        )}
      </div>
      <div className="vl-auth-decor-foot">
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 8 }}>
          <VellumSeal size={28} char="审" />
          <span style={{ fontFamily: "var(--mono)", fontSize: 11, letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--ink-3)" }}>EDITOR&apos;S MARK</span>
        </div>
        「教官读你的稿,不替你写完它。」
      </div>
    </div>
  );
}

function FormPane({ children }: { children: React.ReactNode }) {
  return <div className="vl-auth-form-pane">{children}</div>;
}

function Field({
  num, label, placeholder, type = "text", right,
}: { num: string; label: string; placeholder: string; type?: string; right?: React.ReactNode }) {
  return (
    <label className="vl-auth-field">
      <span className="vl-auth-field-head">
        <span className="vl-auth-field-k">
          <span className="vl-auth-field-num">{num}</span>
          <span>{label}</span>
        </span>
        {right}
      </span>
      <input type={type} placeholder={placeholder} />
    </label>
  );
}

function FieldSelect({ num, label, options }: { num: string; label: string; options: string[] }) {
  return (
    <label className="vl-auth-field">
      <span className="vl-auth-field-head">
        <span className="vl-auth-field-k">
          <span className="vl-auth-field-num">{num}</span>
          <span>{label}</span>
        </span>
      </span>
      <select defaultValue="">
        <option value="" disabled>{options[0]}</option>
        {options.slice(1).map((o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  );
}
