"use client";

import * as React from "react";

export interface DailyPoint {
  date: string;
  passRate: number;
  avgIssues: number;
  total: number;
}

export function TrendLineChartClient({ points }: { points: DailyPoint[] }) {
  const W = 560, H = 140;
  const PAD = { top: 12, right: 8, bottom: 28, left: 36 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);
  const svgRef = React.useRef<SVGSVGElement>(null);

  if (points.length < 2) {
    return (
      <div style={{ height: H, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink-3)", fontSize: 13 }}>
        数据不足，暂无趋势
      </div>
    );
  }

  const n = points.length;
  const xOf = (i: number) => PAD.left + (i / (n - 1)) * innerW;
  const passY = (v: number) => PAD.top + (1 - v) * innerH;
  const maxIssues = Math.max(...points.map((p) => p.avgIssues), 1);
  const issueY = (v: number) => PAD.top + (1 - v / maxIssues) * innerH;

  const passPoints = points.map((p, i) => `${xOf(i)},${passY(p.passRate)}`).join(" ");
  const issuePoints = points.map((p, i) => `${xOf(i)},${issueY(p.avgIssues)}`).join(" ");
  const passArea = [
    `M ${xOf(0)} ${passY(points[0].passRate)}`,
    ...points.slice(1).map((p, i) => `L ${xOf(i + 1)} ${passY(p.passRate)}`),
    `L ${xOf(n - 1)} ${H - PAD.bottom}`,
    `L ${xOf(0)} ${H - PAD.bottom}`,
    "Z",
  ].join(" ");

  const tickStep = Math.max(1, Math.floor(n / 6));
  const xTicks = points
    .map((p, i) => ({ i, label: p.date }))
    .filter((_, i) => i % tickStep === 0 || i === n - 1);

  function handleMouseMove(e: React.MouseEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    let closest = 0, minDist = Infinity;
    points.forEach((_, i) => {
      const d = Math.abs(xOf(i) - relX);
      if (d < minDist) { minDist = d; closest = i; }
    });
    setHoverIdx(closest);
  }

  const hp = hoverIdx !== null ? points[hoverIdx] : null;
  const hx = hoverIdx !== null ? xOf(hoverIdx) : null;

  return (
    <div style={{ position: "relative" }}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: "100%", height: "auto", display: "block", overflow: "visible", cursor: "crosshair" }}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="pass-area-grad-c" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="oklch(0.55 0.16 35 / 0.20)" />
            <stop offset="100%" stopColor="oklch(0.55 0.16 35 / 0)" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <g key={v}>
            <line x1={PAD.left} y1={passY(v)} x2={W - PAD.right} y2={passY(v)}
              stroke="var(--line)" strokeWidth={0.6} strokeDasharray="3 3" />
            <text x={PAD.left - 4} y={passY(v) + 3.5} textAnchor="end"
              fontSize={9} fill="var(--ink-4)" fontFamily="var(--font-mono)">
              {v * 100}%
            </text>
          </g>
        ))}
        <path d={passArea} fill="url(#pass-area-grad-c)" />
        <polyline points={passPoints} fill="none" stroke="var(--terra)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <polyline points={issuePoints} fill="none" stroke="var(--ink-3)" strokeWidth={1.5}
          strokeDasharray="4 3" strokeLinejoin="round" strokeLinecap="round" />
        {xTicks.map(({ i, label }) => (
          <text key={i} x={xOf(i)} y={H - PAD.bottom + 14} textAnchor="middle"
            fontSize={9} fill="var(--ink-4)" fontFamily="var(--font-mono)">{label}</text>
        ))}
        {points.map((p, i) => hoverIdx !== i && (
          <circle key={i} cx={xOf(i)} cy={passY(p.passRate)} r={2.5}
            fill="var(--terra)" stroke="var(--paper)" strokeWidth={1} />
        ))}
        {/* hover 竖线 */}
        {hx !== null && hp && (
          <>
            <line x1={hx} x2={hx} y1={PAD.top} y2={H - PAD.bottom}
              stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
            <circle cx={hx} cy={passY(hp.passRate)} r={5}
              fill="var(--terra)" stroke="white" strokeWidth={2} />
            <circle cx={hx} cy={issueY(hp.avgIssues)} r={4}
              fill="var(--ink-3)" stroke="white" strokeWidth={2} />
          </>
        )}
      </svg>
      {/* Tooltip */}
      {hp && hx !== null && (
        <div style={{
          position: "absolute",
          top: 4,
          left: `clamp(0px, calc(${((hx - PAD.left) / innerW) * 100}% - 80px), calc(100% - 160px))`,
          background: "var(--ink)",
          color: "white",
          borderRadius: 8,
          padding: "8px 12px",
          fontSize: 12,
          fontFamily: "var(--font-mono)",
          pointerEvents: "none",
          whiteSpace: "nowrap",
          boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
          zIndex: 10,
          lineHeight: 1.7,
        }}>
          <div style={{ fontWeight: 600, marginBottom: 3, fontFamily: "var(--font-display)", fontSize: 13 }}>{hp.date}</div>
          <div>需求通过率 <span style={{ color: "oklch(0.85 0.12 35)" }}>{(hp.passRate * 100).toFixed(1)}%</span></div>
          <div>问题/需求 <span style={{ color: "#ccc" }}>{hp.avgIssues.toFixed(2)}</span></div>
          <div>通过需求数 <span style={{ color: "#ccc" }}>{hp.total} 条</span></div>
        </div>
      )}
    </div>
  );
}
