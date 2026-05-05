"use client";

/**
 * Atelier · 登录 / 注册
 * mascot 区严格保留 · form 侧融合玻璃感 + 衬线斜体 + 微金箔.
 */

import * as React from "react";
import Link from "next/link";
import AnimatedCharacters from "@/components/business/AnimatedCharacters";
import DocCritique from "@/components/business/DocCritique";
import { atelierCss, AtelierSprig } from "../sharedCss";

const localCss = `
.at-auth-shell {
  display: grid; grid-template-columns: 1fr 1fr; gap: 0;
  background: oklch(1 0 0 / 0.7);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  border: 1px solid oklch(1 0 0 / 0.7);
  border-radius: 28px;
  overflow: hidden;
  box-shadow:
    0 1px 0 oklch(1 0 0 / 0.85) inset,
    0 18px 48px oklch(0.20 0.04 280 / 0.06),
    0 48px 100px oklch(0.20 0.04 280 / 0.04);
  min-height: 580px;
}
.at-auth-shell-r .at-auth-decor { order: 2; border-left: 1px solid var(--line); border-right: 0; }
.at-auth-shell-r .at-auth-form-pane { order: 1; }

.at-auth-decor {
  position: relative;
  background:
    radial-gradient(700px 400px at 30% 0%, oklch(0.96 0.06 60 / 0.6), transparent 60%),
    linear-gradient(180deg, oklch(0.97 0.02 75), oklch(0.96 0.04 60 / 0.5));
  padding: 36px 36px 28px;
  display: flex; flex-direction: column; justify-content: space-between;
  border-right: 1px solid var(--line);
  overflow: hidden;
}
.at-auth-decor-glow {
  position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(400px 300px at 80% 80%, oklch(0.55 0.16 35 / 0.18), transparent 60%);
}
.at-auth-decor > *:not(.at-auth-decor-glow) { position: relative; z-index: 1; }
.at-auth-decor-top { display: flex; flex-direction: column; gap: 4px; }
.at-auth-brand-big {
  font-family: var(--serif); font-size: 32px;
  font-weight: 400; letter-spacing: -0.02em;
  display: flex; align-items: baseline; gap: 8px;
}
.at-auth-brand-big em { color: var(--terra); font-size: 28px; }
.at-auth-decor-sub {
  font-family: var(--mono); font-size: 11px;
  letter-spacing: 0.20em; color: var(--ink-3);
  text-transform: uppercase;
}
.at-auth-decor-mid { flex: 1; display: flex; align-items: center; justify-content: center; padding: 18px 0; }
.at-auth-decor-foot {
  font-family: var(--serif); font-size: 18px;
  color: var(--ink-2); line-height: 1.5;
  font-style: italic;
  border-top: 1px solid var(--line); padding-top: 14px;
}

.at-auth-form-pane {
  background: oklch(1 0 0 / 0.55);
  padding: 56px 56px;
  display: flex; flex-direction: column; justify-content: center;
}

.at-auth-form { display: flex; flex-direction: column; gap: 16px; max-width: 380px; }
.at-auth-field { display: flex; flex-direction: column; gap: 6px; }
.at-auth-field-head { display: flex; align-items: baseline; justify-content: space-between; }
.at-auth-field-k { font-size: 13px; font-weight: 500; color: var(--ink-2); font-family: var(--sans); }
.at-auth-field input, .at-auth-field select {
  font-family: var(--sans); font-size: 15px;
  padding: 14px 18px;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 14px;
  color: var(--ink); outline: none;
  transition: all 160ms;
}
.at-auth-field input::placeholder { color: var(--ink-4); }
.at-auth-field input:focus, .at-auth-field select:focus {
  border-color: var(--terra);
  box-shadow: 0 0 0 4px oklch(0.55 0.16 35 / 0.10);
}

.at-auth-check {
  display: flex; gap: 10px; align-items: center;
  font-size: 13.5px; color: var(--ink-2);
  cursor: pointer; margin: 4px 0;
}
.at-auth-check input { width: 16px; height: 16px; accent-color: var(--terra); }

.at-auth-tiny { font-size: 12.5px; color: var(--ink-3); text-decoration: none; }
.at-auth-tiny:hover { color: var(--terra); }
.at-auth-tiny-strong { color: var(--terra); font-weight: 500; }

.at-auth-cta {
  display: inline-flex; align-items: center; justify-content: center; gap: 12px;
  margin-top: 8px;
  background: var(--ink); color: var(--paper);
  padding: 16px 24px;
  border: 0; border-radius: 999px;
  font-family: var(--sans); font-size: 14.5px; font-weight: 500;
  cursor: pointer; transition: all 200ms;
}
.at-auth-cta:hover { background: var(--terra); transform: translateY(-2px); }
.at-auth-arrow { font-family: var(--serif); font-size: 20px; font-style: italic; transition: transform 200ms; }
.at-auth-cta:hover .at-auth-arrow { transform: translateX(4px); }

.at-auth-divider {
  text-align: center; font-size: 12px; color: var(--ink-3);
  margin: 4px 0;
  position: relative;
}
.at-auth-divider span { background: oklch(1 0 0 / 0.55); padding: 0 12px; position: relative; z-index: 1; }
.at-auth-divider::before {
  content: ""; position: absolute;
  left: 0; right: 0; top: 50%;
  height: 1px; background: var(--line);
}

.at-auth-q { text-align: center; font-size: 13.5px; color: var(--ink-2); }

@media (max-width: 1080px) {
  .at-auth-shell, .at-auth-shell-r { grid-template-columns: 1fr; }
  .at-auth-shell-r .at-auth-decor { order: 0; border-left: 0; border-bottom: 1px solid var(--line); }
  .at-auth-decor { border-right: 0; border-bottom: 1px solid var(--line); }
  .at-auth-form-pane { padding: 36px 28px; }
}
`;

export default function AtelierAuth() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: atelierCss + localCss }} />
      <div className="at-root" style={{ paddingBottom: 80 }}>
        <header className="at-nav">
          <div className="at-nav-l">
            <Link href="/design-preview" className="at-back">←</Link>
            <span className="at-brand"><span className="at-brand-mark">✦</span> doc-scorer</span>
            <span className="at-nav-sep">/</span>
            <span className="at-nav-section"><em>Auth Preview</em></span>
          </div>
          <div className="at-nav-r"><span className="at-mono at-mute">№ 07 · Atelier</span></div>
        </header>

        <Section eyebrow="01 / SIGN IN" title={<>欢迎回来,<em>稿子在桌上等你。</em></>} sub="进入设计室继续未完的批注。">
          <Shell decorRight={false}>
            <Decor mode="login" />
            <FormPane>
              <form className="at-auth-form" onSubmit={(e) => e.preventDefault()}>
                <Field label="账号" placeholder="邮箱或手机号" />
                <Field label="密码" placeholder="至少 8 位" type="password"
                       right={<a href="#" className="at-auth-tiny">忘记了 ?</a>} />
                <label className="at-auth-check">
                  <input type="checkbox" defaultChecked />
                  <span>七日内保持登录</span>
                </label>
                <button className="at-auth-cta" type="button">
                  进入 <span className="at-auth-arrow">→</span>
                </button>
                <div className="at-auth-divider"><span>或</span></div>
                <div className="at-auth-q">还没有账号 ? <a href="#" className="at-auth-tiny at-auth-tiny-strong">联系管理员开户</a></div>
              </form>
            </FormPane>
          </Shell>
        </Section>

        <Section eyebrow="02 / REGISTER" title={<>第一次来,<em>留个名字。</em></>} sub="先在花名册上确认你是谁,再发给你账户。">
          <Shell decorRight={true}>
            <FormPane>
              <form className="at-auth-form" onSubmit={(e) => e.preventDefault()}>
                <FieldSelect label="部门" options={["请选择部门", "销售部 · 华东大区 · 华东技术", "销售部 · 华南大区 · 华南技术", "产品部 · 标准化中心", "研发部 · 研发管理"]} />
                <Field label="姓名" placeholder="周剑辉"
                       right={<span className="at-mute" style={{ fontSize: 12 }}>必须与花名册一致</span>} />
                <Field label="账号" placeholder="邮箱或手机号" />
                <Field label="密码" placeholder="≥ 8 位 · 含字母与数字" type="password" />
                <button className="at-auth-cta" type="button">
                  登记入册 <span className="at-auth-arrow">→</span>
                </button>
                <div className="at-auth-q">已经在册 ? <a href="#" className="at-auth-tiny at-auth-tiny-strong">回到登录</a></div>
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
  eyebrow, title, sub, children,
}: { eyebrow: string; title: React.ReactNode; sub: string; children: React.ReactNode }) {
  return (
    <section style={{ maxWidth: 1280, margin: "32px auto 0", padding: "0 32px" }}>
      <div style={{ maxWidth: 720, margin: "0 0 28px" }}>
        <div className="at-eyebrow">
          <span className="at-eyebrow-rule" />
          <span>{eyebrow}</span>
        </div>
        <h1 className="at-h1" style={{ marginTop: 12, marginBottom: 12 }}>{title}</h1>
        <p style={{ fontSize: 16, color: "var(--ink-3)", margin: 0 }}>{sub}</p>
      </div>
      {children}
    </section>
  );
}

function Shell({ decorRight, children }: { decorRight: boolean; children: React.ReactNode }) {
  return <div className={`at-auth-shell ${decorRight ? "at-auth-shell-r" : ""}`}>{children}</div>;
}

function Decor({ mode }: { mode: "login" | "register" }) {
  return (
    <div className="at-auth-decor">
      <div className="at-auth-decor-glow" aria-hidden />
      <div className="at-auth-decor-top">
        <span className="at-auth-brand-big">
          <em>✦</em>
          doc-scorer
        </span>
        <span className="at-auth-decor-sub">REQUIREMENTS &middot; DOC REVIEW</span>
      </div>
      <div className="at-auth-decor-mid">
        {mode === "register" ? (
          <DocCritique isTyping={false} showPassword={false} passwordLength={0} mode="idle" />
        ) : (
          <AnimatedCharacters isTyping={false} showPassword={false} passwordLength={0} />
        )}
      </div>
      <div className="at-auth-decor-foot">
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
          <AtelierSprig size={16} />
        </div>
        「教官读你的稿,不替你写完它。」
      </div>
    </div>
  );
}

function FormPane({ children }: { children: React.ReactNode }) {
  return <div className="at-auth-form-pane">{children}</div>;
}

function Field({
  label, placeholder, type = "text", right,
}: { label: string; placeholder: string; type?: string; right?: React.ReactNode }) {
  return (
    <label className="at-auth-field">
      <span className="at-auth-field-head">
        <span className="at-auth-field-k">{label}</span>
        {right}
      </span>
      <input type={type} placeholder={placeholder} />
    </label>
  );
}

function FieldSelect({ label, options }: { label: string; options: string[] }) {
  return (
    <label className="at-auth-field">
      <span className="at-auth-field-head">
        <span className="at-auth-field-k">{label}</span>
      </span>
      <select defaultValue="">
        <option value="" disabled>{options[0]}</option>
        {options.slice(1).map((o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  );
}
