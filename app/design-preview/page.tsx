/**
 * /design-preview —— 三个视觉方向 (浅色) × 多个页面 索引页
 */

import Link from "next/link";

export const metadata = { title: "Design Preview · doc-scorer" };

interface Card {
  href: string;
  label: string;
  side: "业务端" | "管理端";
}
interface Direction {
  key: string;
  num: string;
  name: string;
  tagline: string;
  blurb: string;
  fontSans: string;
  bg: string;
  ink: string;
  accent: string;
  serifTitle?: boolean;
  cards: Card[];
}

const DIRS: Direction[] = [
  {
    key: "atelier",
    num: "07",
    name: "Atelier · 设计室",
    tagline: "暖向融合 · 工作室",
    blurb:
      "暖米黄 + 赤陶土 + Fraunces 粗壮衬线 + 玻璃感软卡 + 微金箔 sprig。安静、奢侈、手工感,像一本手装记事本。",
    fontSans: '"Geist", "Noto Sans SC", -apple-system, sans-serif',
    bg: "oklch(0.975 0.012 75)",
    ink: "oklch(0.20 0.030 280)",
    accent: "oklch(0.55 0.16 35)",
    serifTitle: true,
    cards: [
      { href: "/design-preview/atelier/home", label: "首页 · 设计室入口", side: "业务端" },
      { href: "/design-preview/atelier/business", label: "审稿成绩 · 圆环 + 衬线斜体", side: "业务端" },
      { href: "/design-preview/atelier/history", label: "档案室 · 时间线 + 卡片", side: "业务端" },
      { href: "/design-preview/atelier/admin", label: "工作室总览 · 玻璃 KPI", side: "管理端" },
      { href: "/design-preview/atelier/cases", label: "作品集 · 案例库", side: "管理端" },
      { href: "/design-preview/atelier/auth", label: "登录 + 注册", side: "业务端" },
    ],
  },
  {
    key: "vellum",
    num: "08",
    name: "Vellum · 学者笔记",
    tagline: "冷向融合 · 研究专著",
    blurb:
      "冷羊皮纸 + 牛津深蓝 + 朱砂红印 + Instrument Serif 纤细衬线 + 细线方框 + 边注脚注 + 编号注释。Atelier 的对照面 — 冷、严谨、像一本研究笔记本。",
    fontSans: '"Geist", "Noto Sans SC", -apple-system, sans-serif',
    bg: "oklch(0.97 0.008 230)",
    ink: "oklch(0.18 0.025 230)",
    accent: "oklch(0.40 0.12 250)",
    serifTitle: true,
    cards: [
      { href: "/design-preview/vellum/home", label: "首页 · 笔记本入口", side: "业务端" },
      { href: "/design-preview/vellum/business", label: "审稿专论 · 边注 + 朱印", side: "业务端" },
      { href: "/design-preview/vellum/history", label: "档案 · 编号目录", side: "业务端" },
      { href: "/design-preview/vellum/admin", label: "研究室总览 · 双栏数据", side: "管理端" },
      { href: "/design-preview/vellum/cases", label: "案例文集 · 论文式排版", side: "管理端" },
      { href: "/design-preview/vellum/auth", label: "登录 + 注册", side: "业务端" },
    ],
  },
];

export default function DesignPreviewIndex() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: idxCss }} />
      <div className="dpx-root">
        <header className="dpx-head">
          <div className="dpx-head-rail">
            <span>doc-scorer</span>
            <span>·</span>
            <span>融合方向 · 暖 (07) vs 冷 (08) · 二选一</span>
            <span>·</span>
            <span>2026 · 05 · 05</span>
          </div>
          <h1 className="dpx-h1">
            两种<em>融合</em>角度。
          </h1>
          <p className="dpx-sub">
            № 07 Atelier 偏暖、衬线粗、玻璃感软卡。<br />
            № 08 Vellum 偏冷、衬线纤细、细线方框 + 边注脚注。<br />
            完全相反的两面,选你更想推到全站的那一套。
          </p>
        </header>

        <main className="dpx-grid">
          {DIRS.map((d) => (
            <article
              key={d.key}
              className="dpx-card"
              style={{ background: d.bg, color: d.ink }}
            >
              <header className="dpx-card-head">
                <span className="dpx-card-no" style={{ color: d.accent }}>№ {d.num}</span>
                <span className="dpx-card-tag">{d.tagline}</span>
              </header>
              <h2
                className="dpx-card-name"
                style={{
                  fontFamily: d.serifTitle
                    ? d.key === "atelier"
                      ? '"Fraunces", Georgia, serif'
                      : '"Instrument Serif", Georgia, serif'
                    : d.fontSans,
                  fontStyle: d.key === "linen" ? "italic" : "normal",
                  fontWeight: 500,
                  letterSpacing: "-0.025em",
                }}
              >
                {d.name}
              </h2>
              <p className="dpx-card-blurb" style={{ fontFamily: d.fontSans }}>{d.blurb}</p>
              <div
                className="dpx-card-swatch"
                style={{
                  background: `linear-gradient(90deg, ${d.bg} 0 33%, ${d.ink} 33% 66%, ${d.accent} 66% 100%)`,
                }}
              />
              <ul className="dpx-card-links">
                {d.cards.map((c) => (
                  <li key={c.href}>
                    <Link
                      href={c.href}
                      className="dpx-card-link"
                      style={{ borderColor: d.accent, fontFamily: d.fontSans }}
                    >
                      <span className="dpx-card-side" style={{ color: d.accent }}>{c.side}</span>
                      <span className="dpx-card-lbl">{c.label}</span>
                      <span className="dpx-card-arrow" style={{ color: d.accent }}>→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </main>

        <footer className="dpx-foot">
          <span>看完告诉我哪个方向 — 我把那套全推上去。也可以混搭。</span>
        </footer>
      </div>
    </>
  );
}

const idxCss = `
.dpx-root {
  --bg: oklch(0.99 0.003 270);
  --ink: oklch(0.17 0.02 280);
  --ink-3: oklch(0.50 0.01 280);
  --line: oklch(0.88 0.01 280);
  font-family: "Bricolage Grotesque", "Noto Sans SC", -apple-system, sans-serif;
  background:
    radial-gradient(1000px 600px at 80% -100px, oklch(0.92 0.06 30 / 0.20), transparent 70%),
    var(--bg);
  color: var(--ink);
  min-height: 100vh;
  padding: 64px 56px 80px;
  -webkit-font-smoothing: antialiased;
}
.dpx-head { max-width: 1240px; margin: 0 auto 56px; }
.dpx-head-rail {
  display: flex; gap: 14px; align-items: center;
  font-family: "JetBrains Mono", monospace;
  font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase;
  color: var(--ink-3); margin-bottom: 28px;
}
.dpx-h1 {
  font-family: "Fraunces", Georgia, serif;
  font-variation-settings: "opsz" 144, "SOFT" 30, "WONK" 1;
  font-size: 88px; font-weight: 500; line-height: 1; letter-spacing: -0.04em;
  margin: 0 0 18px;
}
.dpx-h1 em {
  font-family: "Instrument Serif", Georgia, serif;
  font-style: italic; font-weight: 400;
  color: oklch(0.42 0.18 22); letter-spacing: -0.02em;
}
.dpx-sub {
  max-width: 640px;
  font-size: 16px; line-height: 1.6; color: var(--ink-3); margin: 0;
}

.dpx-grid {
  max-width: 1320px; margin: 0 auto;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 24px;
}
@media (max-width: 1080px) { .dpx-grid { grid-template-columns: 1fr; } }

.dpx-card {
  border-radius: 12px;
  padding: 28px 28px 20px;
  border: 1px solid oklch(0.20 0.02 280 / 0.10);
  position: relative;
  display: flex; flex-direction: column;
  transition: transform 200ms ease, box-shadow 200ms ease;
}
.dpx-card:hover { transform: translateY(-4px); box-shadow: 0 24px 60px oklch(0.20 0.02 280 / 0.12); }

.dpx-card-head {
  display: flex; align-items: baseline; justify-content: space-between;
  font-family: "JetBrains Mono", monospace;
  font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase;
  margin-bottom: 16px;
}
.dpx-card-no { font-weight: 700; }
.dpx-card-tag { opacity: 0.7; }

.dpx-card-name {
  font-size: 44px; line-height: 1; margin: 0 0 14px;
  font-variation-settings: "opsz" 96;
}
.dpx-card-blurb { font-size: 13.5px; line-height: 1.6; opacity: 0.78; margin: 0 0 20px; }

.dpx-card-swatch {
  height: 8px; border-radius: 2px; margin-bottom: 18px;
  border: 1px solid oklch(0.20 0.02 280 / 0.15);
}

.dpx-card-links { list-style: none; padding: 0; margin: 0 0 4px; display: flex; flex-direction: column; gap: 6px; }
.dpx-card-link {
  display: grid; grid-template-columns: 70px 1fr auto; align-items: center; gap: 10px;
  padding: 10px 12px;
  border: 1px solid;
  background: transparent;
  text-decoration: none;
  font-size: 12.5px;
  color: inherit;
  transition: background 160ms ease, transform 160ms ease;
}
.dpx-card-link:hover {
  background: oklch(0 0 0 / 0.04);
  transform: translateX(4px);
  text-decoration: none;
}
.dpx-card-side {
  font-family: "JetBrains Mono", monospace;
  font-size: 9.5px; letter-spacing: 0.18em; text-transform: uppercase;
  font-weight: 700;
}
.dpx-card-lbl { font-weight: 500; }
.dpx-card-arrow { font-size: 16px; }

.dpx-foot {
  max-width: 1320px; margin: 56px auto 0;
  font-size: 13px; color: var(--ink-3);
  border-top: 1px solid var(--line); padding-top: 22px;
}
`;
