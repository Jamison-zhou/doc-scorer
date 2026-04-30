"use client";

import { useEffect, useState } from "react";

interface Dimension {
  name: string;
  score: number;
  max: number;
  comment: string;
}

interface Props {
  score: number;
  grade: string;
  gradeLabel: string;
  dimensions: Dimension[];
}

const gradeMeta: Record<string, { tone: string; bg: string; label: string }> = {
  S: { tone: "oklch(0.45 0.12 145)", bg: "oklch(0.95 0.04 145)", label: "可直接转研发" },
  A: { tone: "oklch(0.40 0.04 60)",  bg: "oklch(0.94 0.01 60)",  label: "小幅修改后转研发" },
  B: { tone: "oklch(0.55 0.13 75)",  bg: "oklch(0.96 0.05 75)",  label: "需要补充澄清" },
  C: { tone: "oklch(0.50 0.18 30)",  bg: "oklch(0.96 0.05 30)",  label: "退回重写" },
};

const dimTone = (s: number, m: number) => {
  const p = s / m;
  if (p >= 0.9) return "oklch(0.52 0.10 145)";
  if (p >= 0.75) return "oklch(0.20 0.012 60)";
  if (p >= 0.6) return "oklch(0.62 0.13 75)";
  return "oklch(0.50 0.18 30)";
};

export default function ScoreCircle({ score, grade, gradeLabel, dimensions }: Props) {
  const [n, setN] = useState(0);
  const meta = gradeMeta[grade] ?? { tone: "oklch(0.20 0.012 60)", bg: "oklch(0.94 0.01 60)", label: gradeLabel };

  useEffect(() => {
    const start = performance.now();
    const duration = 600;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - p, 4);
      setN(Math.round(score * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [score]);

  return (
    <section className="space-y-6" aria-label="评分总览">
      {/* Score header */}
      <div>
        <div className="text-xs uppercase tracking-wider text-ink-mute mb-2">总分</div>
        <div className="flex items-baseline gap-3">
          <span
            className="text-3xl font-semibold tracking-tight num"
            style={{ fontFeatureSettings: '"tnum", "lnum"' }}
          >
            {n}
          </span>
          <span className="text-sm text-ink-mute">/ 100</span>
        </div>
      </div>

      {/* Grade chip */}
      <div className="flex items-center gap-2.5">
        <span
          className="inline-flex items-center justify-center w-8 h-8 text-base font-semibold num"
          style={{ background: meta.bg, color: meta.tone, borderRadius: 3 }}
        >
          {grade}
        </span>
        <span className="text-sm text-ink">{gradeLabel || meta.label}</span>
      </div>

      {/* Dimensions — compact list with inline comment */}
      <div className="pt-5 border-t border-rule">
        <div className="text-xs uppercase tracking-wider text-ink-mute mb-4">维度</div>
        <ul className="space-y-5">
          {dimensions.map((d) => {
            const pct = (d.score / d.max) * 100;
            const tone = dimTone(d.score, d.max);
            return (
              <li key={d.name}>
                <div className="flex items-baseline justify-between gap-3 mb-1.5">
                  <span className="text-sm text-ink">{d.name}</span>
                  <span className="text-sm num text-ink-soft shrink-0">
                    <span className="font-medium" style={{ color: tone }}>{d.score}</span>
                    <span className="text-ink-mute"> / {d.max}</span>
                  </span>
                </div>
                <div className="h-[3px] bg-surface-3 overflow-hidden mb-2">
                  <div
                    className="h-full origin-left animate-bar-fill"
                    style={{ width: `${pct}%`, background: tone }}
                  />
                </div>
                {d.comment && (
                  <p className="text-xs text-ink-mute leading-relaxed">{d.comment}</p>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
