/**
 * Atelier · 设计室 共享 CSS
 *
 * 融合策略:
 *   - 玻璃感卡片 (取 № 03) + Fraunces 衬线 (取 № 06)
 *   - 暖米黄底 (75 hue,介于 № 03 的冷蓝 240 与 № 06 的暖黄 100 之间)
 *   - 单一赤陶土 accent (35 hue,比 № 03 的亮橘冷一点,比 № 06 的玫瑰红温一点)
 *   - 副色沙鼠尾草 (175 hue,比 № 06 的鼠尾草冷)
 *   - 节制装饰: 仅 ✦ + 微型金箔 sprig 在章节交界,不堆
 *   - 微型 deckle (毛边) 横线: 比直线更有手工感
 */

export const atelierCss = `
.at-root {
  --paper:    oklch(0.975 0.012 75);
  --paper-2:  oklch(0.95 0.024 75);
  --paper-3:  oklch(0.92 0.040 70);
  --ink:      oklch(0.20 0.030 280);
  --ink-2:    oklch(0.34 0.022 280);
  --ink-3:    oklch(0.52 0.014 280);
  --ink-4:    oklch(0.70 0.010 280);
  --line:     oklch(0.86 0.018 75);
  --line-2:   oklch(0.78 0.025 75);

  /* 单一暖土色 accent */
  --terra:    oklch(0.55 0.16 35);
  --terra-2:  oklch(0.62 0.14 38);
  --terra-soft: oklch(0.94 0.06 30);

  /* 副色 — 沙鼠尾草 (cool sage) */
  --sage:     oklch(0.50 0.07 175);
  --sage-soft: oklch(0.94 0.04 165);

  /* gold foil for tiny accents */
  --gold:     oklch(0.72 0.13 80);

  --serif: "Fraunces", "Source Han Serif SC", "Noto Serif SC", Georgia, serif;
  --sans:  "Geist", "Noto Sans SC", -apple-system, "Segoe UI", sans-serif;
  --mono:  "JetBrains Mono", ui-monospace, monospace;

  background:
    radial-gradient(900px 500px at 12% -10%, oklch(0.96 0.06 60 / 0.42), transparent 60%),
    radial-gradient(700px 500px at 88% 110%, oklch(0.94 0.05 280 / 0.32), transparent 60%),
    var(--paper);
  color: var(--ink);
  font-family: var(--sans);
  font-size: 14.5px;
  line-height: 1.6;
  min-height: 100vh;
  -webkit-font-smoothing: antialiased;
  font-feature-settings: "ss01", "cv11";
}
.at-root::before {
  content: ""; position: fixed; inset: 0;
  pointer-events: none; z-index: 0;
  background-image: radial-gradient(oklch(0.30 0.04 280 / 0.022) 1px, transparent 1px);
  background-size: 4px 4px;
}
.at-root > * { position: relative; z-index: 1; }
.at-root em { font-family: var(--serif); font-style: italic; font-weight: 400; }
.at-mono { font-family: var(--mono); font-feature-settings: "tnum"; font-size: 12.5px; letter-spacing: 0; }
.at-mute { color: var(--ink-3); }
.at-r { text-align: right; }

/* —— top nav —— */
.at-nav {
  max-width: 1280px; margin: 0 auto;
  padding: 22px 32px;
  display: flex; align-items: center; justify-content: space-between;
}
.at-nav-l { display: flex; align-items: center; gap: 14px; }
.at-back {
  display: inline-grid; place-items: center;
  width: 36px; height: 36px; border-radius: 999px;
  background: var(--paper); color: var(--ink);
  font-size: 18px; text-decoration: none;
  border: 1px solid var(--line);
  transition: all 200ms;
}
.at-back:hover { background: var(--ink); color: var(--paper); }
.at-brand {
  font-family: var(--serif); font-size: 24px;
  font-weight: 500; letter-spacing: -0.02em;
  display: flex; align-items: baseline; gap: 6px;
}
.at-brand-mark {
  font-style: italic; color: var(--terra); font-size: 22px;
  font-weight: 400;
}
.at-nav-sep { color: var(--ink-4); }
.at-nav-section { font-family: var(--serif); font-style: italic; font-size: 18px; color: var(--ink-2); }
.at-nav-r { display: flex; align-items: center; gap: 12px; }
.at-pill {
  font-family: var(--mono); font-size: 11.5px;
  padding: 6px 12px; border-radius: 999px;
  background: var(--paper); border: 1px solid var(--line);
  color: var(--ink-2);
}
.at-avatar {
  display: inline-grid; place-items: center;
  width: 36px; height: 36px; border-radius: 999px;
  background: linear-gradient(135deg, var(--terra), oklch(0.45 0.10 320));
  color: var(--paper); font-weight: 500; font-size: 14px;
  font-family: var(--serif); font-style: italic;
}

/* —— main —— */
.at-main { max-width: 1280px; margin: 0 auto; padding: 16px 32px 56px; }

/* —— eyebrow + title —— */
.at-eyebrow {
  display: inline-flex; gap: 10px; align-items: center;
  font-family: var(--mono); font-size: 11px;
  letter-spacing: 0.22em; text-transform: uppercase;
  color: var(--terra); font-weight: 600;
}
.at-eyebrow-rule {
  display: inline-block; width: 28px; height: 1px;
  background: var(--terra); vertical-align: middle;
}
.at-h1 {
  font-family: var(--serif); font-size: 64px;
  line-height: 1.05; letter-spacing: -0.025em;
  font-weight: 400;
  font-variation-settings: "opsz" 144, "SOFT" 50;
  margin: 12px 0 24px;
}
.at-h1 em { color: var(--terra); }
.at-h2 {
  font-family: var(--serif); font-size: 36px;
  font-weight: 400; line-height: 1.2; letter-spacing: -0.015em;
  font-variation-settings: "opsz" 96, "SOFT" 50;
  margin: 0;
}
.at-h2 em { color: var(--terra); }

/* —— deckle (uneven) rule + ornament —— */
.at-deckle {
  display: flex; align-items: center; gap: 14px;
  margin: 32px 0;
  color: var(--ink-4);
}
.at-deckle::before, .at-deckle::after {
  content: ""; flex: 1;
  background-image: linear-gradient(90deg, transparent 0, var(--line-2) 30%, var(--line-2) 70%, transparent 100%);
  height: 1px;
}
.at-deckle-ico {
  font-family: var(--serif); font-style: italic;
  font-size: 18px; color: var(--terra);
  flex: 0 0 auto;
}
.at-sprig {
  display: inline-block;
  vertical-align: middle;
}

/* —— card (glass + warm inner) —— */
.at-card {
  position: relative;
  background: oklch(1 0 0 / 0.7);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  border: 1px solid oklch(1 0 0 / 0.7);
  border-radius: 22px;
  padding: 24px 26px 22px;
  box-shadow:
    0 1px 0 oklch(1 0 0 / 0.85) inset,
    0 6px 24px oklch(0.20 0.04 280 / 0.05),
    0 24px 60px oklch(0.20 0.04 280 / 0.04);
}
.at-card-warm {
  background: linear-gradient(180deg, oklch(1 0 0 / 0.7), oklch(0.96 0.04 60 / 0.6));
}
.at-card-eyebrow {
  font-family: var(--mono); font-size: 10.5px;
  letter-spacing: 0.22em; text-transform: uppercase;
  color: var(--ink-3); font-weight: 600;
  margin-bottom: 8px;
}

/* —— pill tag —— */
.at-tag {
  display: inline-block;
  font-size: 11px; font-weight: 600;
  padding: 3px 11px; border-radius: 999px;
  letter-spacing: 0.04em;
  font-family: var(--sans);
}
.at-tag-high { background: var(--terra); color: var(--paper); }
.at-tag-mid  { background: oklch(0.94 0.10 80); color: oklch(0.42 0.16 70); border: 1px solid oklch(0.78 0.14 70); }
.at-tag-low  { background: var(--sage-soft); color: var(--sage); border: 1px solid oklch(0.80 0.05 175); }
.at-tag-ok   { background: var(--sage-soft); color: var(--sage); }
.at-tag-fail { background: var(--terra-soft); color: var(--terra); border: 1px solid oklch(0.85 0.08 35); }
.at-tag-q    { background: oklch(0.95 0.005 280); color: var(--ink-3); border: 1px dashed var(--ink-4); }
.at-tag-draft { background: var(--terra-soft); color: var(--terra); }
.at-tag-custom { background: oklch(0.94 0.10 80); color: oklch(0.42 0.16 70); }

/* —— buttons —— */
.at-btn {
  display: inline-flex; align-items: center; gap: 10px;
  padding: 11px 20px;
  font-family: var(--sans); font-size: 13.5px; font-weight: 500;
  border-radius: 999px;
  cursor: pointer;
  text-decoration: none;
  transition: all 200ms;
  border: 1px solid var(--line);
  background: oklch(1 0 0 / 0.6);
  color: var(--ink);
}
.at-btn:hover { background: var(--paper); border-color: var(--ink); }
.at-btn-solid { background: var(--ink); color: var(--paper); border-color: var(--ink); }
.at-btn-solid:hover { background: var(--terra); border-color: var(--terra); }
.at-btn-active { background: var(--ink); color: var(--paper); border-color: var(--ink); }
.at-btn-arrow { font-family: var(--serif); font-size: 18px; font-style: italic; transition: transform 200ms; }
.at-btn:hover .at-btn-arrow { transform: translateX(3px); }

/* —— input —— */
.at-input {
  font-family: var(--sans); font-size: 14px;
  padding: 11px 18px;
  background: oklch(1 0 0 / 0.6);
  border: 1px solid var(--line);
  border-radius: 999px;
  color: var(--ink);
  outline: none;
  transition: all 160ms;
}
.at-input::placeholder { color: var(--ink-4); }
.at-input:focus { border-color: var(--terra); box-shadow: 0 0 0 4px oklch(0.55 0.16 35 / 0.08); background: var(--paper); }

/* —— table —— */
.at-tbl {
  width: 100%; border-collapse: separate; border-spacing: 0;
}
.at-tbl th, .at-tbl td {
  padding: 13px 16px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  font-size: 13.5px;
}
.at-tbl th {
  font-family: var(--mono); font-size: 10.5px;
  letter-spacing: 0.18em; text-transform: uppercase;
  color: var(--ink-3); font-weight: 600;
  background: oklch(1 0 0 / 0.45);
}
.at-tbl tbody tr { transition: background 160ms; }
.at-tbl tbody tr:hover { background: oklch(1 0 0 / 0.85); }
.at-tbl-link { color: var(--terra); text-decoration: none; font-family: var(--serif); font-style: italic; font-size: 16px; }

/* —— foot colophon —— */
.at-foot {
  max-width: 1280px; margin: 56px auto 0;
  padding: 24px 32px 48px;
  border-top: 1px solid var(--line);
  display: grid; grid-template-columns: 1fr auto 1fr;
  align-items: baseline;
  font-family: var(--mono);
  font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase;
  color: var(--ink-3);
}
.at-foot-c {
  font-family: var(--serif); font-style: italic;
  text-transform: none; letter-spacing: -0.005em;
  font-size: 14px; color: var(--terra);
}
.at-foot > :last-child { text-align: right; }
`;

/** 微型金箔 sprig — 比 № 06 简化, 仅 1 行藤 + 5 片小叶, 浅金色 */
export function AtelierSprig({ size = 60 }: { size?: number } = {}) {
  return (
    <svg viewBox="0 0 100 28" width={(size * 100) / 28} height={size} aria-hidden style={{ verticalAlign: "middle" }}>
      <g stroke="oklch(0.65 0.13 80)" strokeWidth="1" fill="none" strokeLinecap="round">
        <path d="M 6 14 Q 50 4, 94 14" />
      </g>
      <g fill="oklch(0.72 0.13 80)" opacity="0.9">
        <ellipse cx="22" cy="12" rx="2" ry="3.2" transform="rotate(-26 22 12)" />
        <ellipse cx="36" cy="9"  rx="2" ry="3.2" transform="rotate(-18 36 9)" />
        <ellipse cx="50" cy="6"  rx="2" ry="3.4" transform="rotate(-2 50 6)" />
        <ellipse cx="64" cy="9"  rx="2" ry="3.2" transform="rotate(18 64 9)" />
        <ellipse cx="78" cy="12" rx="2" ry="3.2" transform="rotate(26 78 12)" />
      </g>
    </svg>
  );
}
