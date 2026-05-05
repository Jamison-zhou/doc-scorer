/**
 * Vellum · 学者笔记 共享 CSS
 *
 * 跟 Atelier 完全相反的融合角度:
 *   - 冷羊皮 (230 hue) vs Atelier 暖米黄 (75 hue)
 *   - 牛津深蓝 (250 hue) vs Atelier 赤陶土 (35 hue)
 *   - Instrument Serif (纤细) vs Atelier Fraunces (粗壮)
 *   - 细线方框 (1px hairline) vs Atelier 玻璃感 (blur + 22px 圆角)
 *   - 边注栏布局 (8/4 主+边) vs Atelier 3 等列玻璃卡
 *   - 编号脚注 ¹ ² ³ vs Atelier ✦ + 金箔 sprig
 *   - 朱砂红印章 (单一闪点) vs Atelier 单一暖土
 */

export const vellumCss = `
.vl-root {
  --paper:    oklch(0.97 0.008 230);
  --paper-2:  oklch(0.95 0.012 230);
  --paper-3:  oklch(0.93 0.018 230);
  --ink:      oklch(0.18 0.025 230);
  --ink-2:    oklch(0.32 0.020 230);
  --ink-3:    oklch(0.50 0.015 230);
  --ink-4:    oklch(0.70 0.010 230);

  --line:     oklch(0.85 0.015 230);
  --line-2:   oklch(0.75 0.020 230);
  --rule:     oklch(0.18 0.025 230);

  /* 主结构色 — 牛津深蓝 */
  --oxford:    oklch(0.40 0.12 250);
  --oxford-2:  oklch(0.55 0.10 250);
  --oxford-soft: oklch(0.92 0.04 250);

  /* 闪点 — 朱砂红 (vermilion). 仅用于章戳 / red-pen mark, 不能滥用 */
  --vermilion: oklch(0.55 0.20 25);
  --vermilion-soft: oklch(0.94 0.06 25);

  /* 副色 — 草绿 (脚注里 OK 状态用) */
  --leaf:      oklch(0.46 0.10 145);

  --serif: "Instrument Serif", "Source Han Serif SC", "Noto Serif SC", Georgia, serif;
  --sans:  "Geist", "Noto Sans SC", -apple-system, "Segoe UI", sans-serif;
  --mono:  "JetBrains Mono", ui-monospace, monospace;

  background: var(--paper);
  color: var(--ink);
  font-family: var(--sans);
  font-size: 14px;
  line-height: 1.6;
  min-height: 100vh;
  -webkit-font-smoothing: antialiased;
}
.vl-root::before {
  content: ""; position: fixed; inset: 0;
  pointer-events: none; z-index: 0;
  background-image:
    repeating-linear-gradient(
      0deg, transparent 0, transparent 27px,
      oklch(0.40 0.12 250 / 0.025) 27px, oklch(0.40 0.12 250 / 0.025) 28px
    );
}
.vl-root > * { position: relative; z-index: 1; }

.vl-root em { font-family: var(--serif); font-style: italic; font-weight: 400; }
.vl-mono { font-family: var(--mono); font-feature-settings: "tnum"; font-size: 12.5px; letter-spacing: 0; }
.vl-mute { color: var(--ink-3); }
.vl-r { text-align: right; }

/* —— masthead —— */
.vl-mast {
  max-width: 1280px; margin: 0 auto;
  padding: 24px 48px 0;
  border-bottom: 1px solid var(--rule);
}
.vl-mast-rail {
  display: flex; align-items: center; gap: 18px;
  font-family: var(--mono); font-size: 11px;
  letter-spacing: 0.18em; text-transform: uppercase;
  color: var(--ink-3);
}
.vl-mast-rail > * + *::before {
  content: "·"; margin-right: 18px; color: var(--ink-4);
}
.vl-mast-back { color: var(--oxford); text-decoration: none; }
.vl-mast-back:hover { text-decoration: underline; }
.vl-mast-tag { color: var(--vermilion); }
.vl-mast-row {
  margin-top: 14px; padding-bottom: 14px;
  display: flex; align-items: baseline; justify-content: space-between;
}
.vl-mast-brand {
  display: flex; align-items: baseline; gap: 14px;
}
.vl-mast-monogram {
  font-family: var(--serif); font-size: 34px;
  font-weight: 400; font-style: italic;
  color: var(--vermilion);
  line-height: 1;
}
.vl-mast-name {
  font-family: var(--serif); font-size: 28px;
  font-weight: 400; letter-spacing: -0.02em;
  line-height: 1;
}
.vl-mast-section {
  font-family: var(--mono); font-size: 11px;
  letter-spacing: 0.22em; text-transform: uppercase;
  color: var(--ink-3);
}
.vl-mast-meta {
  font-family: var(--mono); font-size: 11px;
  letter-spacing: 0.16em; text-transform: uppercase;
  color: var(--ink-3);
  display: flex; gap: 16px; align-items: center;
}

/* —— main —— */
.vl-main { max-width: 1280px; margin: 0 auto; padding: 32px 48px 56px; }

/* —— 主 + 边注栏布局 (signature layout for Vellum) —— */
.vl-grid {
  display: grid;
  grid-template-columns: 1fr 240px;
  gap: 48px;
  align-items: start;
}
@media (max-width: 1080px) {
  .vl-grid { grid-template-columns: 1fr; }
}

/* —— eyebrow (number-style) —— */
.vl-eyebrow {
  display: inline-flex; align-items: baseline; gap: 14px;
  border-top: 2px solid var(--rule);
  border-bottom: 1px solid var(--rule);
  padding: 6px 0;
  font-family: var(--mono); font-size: 11px;
  letter-spacing: 0.22em; text-transform: uppercase;
  color: var(--oxford); font-weight: 600;
}
.vl-eyebrow-num { color: var(--vermilion); }

/* —— h1 / h2 (Instrument Serif italic-leaning) —— */
.vl-h1 {
  font-family: var(--serif); font-size: 76px;
  font-weight: 400; line-height: 1.05;
  letter-spacing: -0.025em;
  margin: 18px 0 24px;
}
.vl-h1 em { color: var(--oxford); }
.vl-h2 {
  font-family: var(--serif); font-size: 36px;
  font-weight: 400; line-height: 1.2; letter-spacing: -0.015em;
  margin: 0;
}
.vl-h2 em { color: var(--oxford); }

/* —— marginalia (right column) —— */
.vl-margin {
  font-size: 13px; line-height: 1.6; color: var(--ink-3);
  border-left: 1px solid var(--line);
  padding-left: 18px;
}
.vl-margin-note {
  display: block; margin-bottom: 14px;
}
.vl-margin-num {
  font-family: var(--mono); font-size: 10.5px;
  letter-spacing: 0.10em;
  color: var(--vermilion); font-weight: 700;
  margin-right: 6px;
}
.vl-margin em { color: var(--ink-2); }

/* —— footnote ref (inline) —— */
.vl-fn {
  font-family: var(--mono); font-size: 10px;
  vertical-align: super; line-height: 0;
  color: var(--vermilion); font-weight: 700;
  margin: 0 1px;
  letter-spacing: 0;
}

/* —— hairline box (Vellum 卡片标志) —— */
.vl-box {
  border: 1px solid var(--rule);
  border-radius: 4px;
  background: var(--paper-2);
  padding: 22px 26px;
}
.vl-box-pale {
  background: var(--paper);
}

/* —— rule lines —— */
.vl-rule { border: 0; border-top: 1px solid var(--rule); margin: 32px 0; }
.vl-rule-thin { border: 0; border-top: 1px solid var(--line); margin: 18px 0; }
.vl-rule-thick { border: 0; border-top: 3px solid var(--rule); margin: 40px 0; }
.vl-rule-double { border: 0; border-top: 3px double var(--rule); margin: 40px 0; }

/* —— vermilion seal (single accent moment) —— */
.vl-seal {
  display: inline-grid; place-items: center;
  width: 64px; height: 64px;
  background: var(--vermilion);
  color: var(--paper);
  font-family: var(--serif); font-size: 24px;
  font-style: italic; line-height: 1;
  border-radius: 8px;
  transform: rotate(-3deg);
  box-shadow: 0 2px 0 oklch(0.45 0.20 25 / 0.6);
}
.vl-seal-sm {
  width: 32px; height: 32px;
  font-size: 14px; border-radius: 4px;
  box-shadow: 0 1px 0 oklch(0.45 0.20 25 / 0.6);
}

/* —— pill tag —— */
.vl-tag {
  display: inline-block;
  font-size: 10.5px; font-weight: 700;
  padding: 3px 9px; border-radius: 3px;
  letter-spacing: 0.10em; text-transform: uppercase;
  font-family: var(--mono);
}
.vl-tag-high { background: var(--vermilion); color: var(--paper); }
.vl-tag-mid  { background: var(--oxford); color: var(--paper); }
.vl-tag-low  { background: transparent; color: var(--ink-3); border: 1px solid var(--ink-4); }
.vl-tag-ok   { background: oklch(0.94 0.06 145); color: var(--leaf); border: 1px solid oklch(0.80 0.07 145); }
.vl-tag-fail { background: var(--vermilion-soft); color: var(--vermilion); border: 1px solid oklch(0.85 0.10 25); }
.vl-tag-q    { background: transparent; color: var(--ink-3); border: 1px dashed var(--ink-4); }
.vl-tag-draft { background: var(--vermilion-soft); color: var(--vermilion); }
.vl-tag-custom { background: oklch(0.94 0.10 80); color: oklch(0.42 0.16 70); border: 1px solid oklch(0.78 0.14 70); }

/* —— buttons —— */
.vl-btn {
  display: inline-flex; align-items: center; gap: 8px;
  padding: 10px 18px;
  font-family: var(--mono); font-size: 11px; font-weight: 700;
  letter-spacing: 0.18em; text-transform: uppercase;
  border-radius: 3px;
  cursor: pointer;
  text-decoration: none;
  transition: all 160ms;
  border: 1px solid var(--rule);
  background: transparent;
  color: var(--ink);
}
.vl-btn:hover { background: var(--ink); color: var(--paper); border-color: var(--ink); }
.vl-btn-solid { background: var(--ink); color: var(--paper); border-color: var(--ink); }
.vl-btn-solid:hover { background: var(--vermilion); border-color: var(--vermilion); }
.vl-btn-active { background: var(--ink); color: var(--paper); border-color: var(--ink); }

.vl-btn-arrow { font-family: var(--serif); font-size: 16px; font-style: italic; }

/* —— input —— */
.vl-input {
  font-family: var(--sans); font-size: 14px;
  padding: 10px 14px;
  background: var(--paper);
  border: 1px solid var(--rule);
  border-radius: 3px;
  color: var(--ink);
  outline: none;
}
.vl-input::placeholder { color: var(--ink-4); }
.vl-input:focus { border-color: var(--oxford); box-shadow: 0 0 0 3px oklch(0.40 0.12 250 / 0.10); }

/* —— table —— */
.vl-tbl {
  width: 100%; border-collapse: separate; border-spacing: 0;
  border-top: 2px solid var(--rule);
  border-bottom: 2px solid var(--rule);
}
.vl-tbl th, .vl-tbl td {
  padding: 11px 14px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  font-size: 13.5px;
}
.vl-tbl th {
  font-family: var(--mono); font-size: 10.5px;
  letter-spacing: 0.18em; text-transform: uppercase;
  color: var(--ink-3); font-weight: 700;
  border-bottom: 2px solid var(--rule);
}
.vl-tbl tbody tr:hover { background: var(--paper-2); }
.vl-tbl-link { color: var(--oxford); text-decoration: none; font-family: var(--serif); font-style: italic; font-size: 16px; }

/* —— colophon footer —— */
.vl-foot {
  max-width: 1280px; margin: 56px auto 0;
  padding: 24px 48px 56px;
  border-top: 3px double var(--rule);
  display: grid; grid-template-columns: 1fr auto 1fr;
  align-items: baseline;
  font-family: var(--mono);
  font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase;
  color: var(--ink-3);
}
.vl-foot-c {
  font-family: var(--serif); font-style: italic;
  text-transform: none; letter-spacing: -0.005em;
  font-size: 14px; color: var(--vermilion);
}
.vl-foot > :last-child { text-align: right; }
`;

/** 朱砂方印 — Vellum 唯一标志性图形 */
export function VellumSeal({ size = 64, char = "审" }: { size?: number; char?: string } = {}) {
  return (
    <span
      className={size <= 36 ? "vl-seal vl-seal-sm" : "vl-seal"}
      style={{
        width: size, height: size, fontSize: size * 0.4,
      }}
      aria-hidden
    >
      {char}
    </span>
  );
}

/** 章节注脚编号 (上标) */
export function VellumFn({ n }: { n: number }) {
  return <sup className="vl-fn">[{n}]</sup>;
}
