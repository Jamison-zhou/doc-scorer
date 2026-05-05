"use client";

import * as React from "react";

export interface DailyTokenPoint {
  day: string;
  tIn: number;
  tOut: number;
}

function fmtK(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export function TokenTrendChartClient({ points }: { points: DailyTokenPoint[] }) {
  const W = 720, H = 120;
  const PAD = { top: 10, right: 8, bottom: 22, left: 8 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);
  const svgRef = React.useRef<SVGSVGElement>(null);

  if (points.length < 2) {
    return (
      <div style={{ height: H, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink-3)", fontSize: 13 }}>
        近 30 天暂无 token 用量数据
      </div>
    );
  }

  const n = points.length;
  const maxTotal = Math.max(...points.map((p) => p.tIn + p.tOut), 1);
  const xOf = (i: number) => PAD.left + (i / (n - 1)) * innerW;
  const yOf = (v: number) => PAD.top + (1 - v / maxTotal) * innerH;

  const inPts = points.map((p, i) => `${xOf(i)},${yOf(p.tIn)}`).join(" ");
  const outPts = points.map((p, i) => `${xOf(i)},${yOf(p.tOut)}`).join(" ");

  const areaPath = [
    `M ${xOf(0)} ${yOf(points[0].tIn)}`,
    ...points.slice(1).map((p, i) => `L ${xOf(i + 1)} ${yOf(p.tIn)}`),
    `L ${xOf(n - 1)} ${H - PAD.bottom}`,
    `L ${xOf(0)} ${H - PAD.bottom}`,
    "Z",
  ].join(" ");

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
  const outRatio = hp ? Math.round((hp.tOut / Math.max(hp.tIn + hp.tOut, 1)) * 100) : 0;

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
          <linearGradient id="usage-area-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="oklch(0.55 0.16 35 / 0.28)" />
            <stop offset="100%" stopColor="oklch(0.55 0.16 35 / 0)" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((i) => (
          <line key={i} x1={PAD.left} x2={W - PAD.right}
            y1={PAD.top + (i / 3) * innerH} y2={PAD.top + (i / 3) * innerH}
            stroke="oklch(0.86 0.02 75)" strokeWidth="1" strokeDasharray="2 4" />
        ))}
        <path d={areaPath} fill="url(#usage-area-grad)" />
        <polyline points={inPts} fill="none" stroke="var(--terra)" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round" />
        <polyline points={outPts} fill="none" stroke="var(--ink-4)" strokeWidth="1.5"
          strokeLinecap="round" strokeLinejoin="round" strokeDasharray="4 3" />
        {hx !== null && hp && (
          <>
            <line x1={hx} x2={hx} y1={PAD.top} y2={H - PAD.bottom}
              stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
            <circle cx={hx} cy={yOf(hp.tIn)} r={4.5} fill="var(--terra)" stroke="white" strokeWidth={2} />
            <circle cx={hx} cy={yOf(hp.tOut)} r={3.5} fill="var(--ink-4)" stroke="white" strokeWidth={1.5} />
          </>
        )}
      </svg>

      {hp && hx !== null && (
        <div style={{
          position: "absolute",
          top: 4,
          left: `clamp(0px, calc(${((hx - PAD.left) / innerW) * 100}% - 80px), calc(100% - 170px))`,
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
          <div style={{ fontWeight: 600, marginBottom: 3, fontFamily: "var(--font-display)", fontSize: 13 }}>{hp.day}</div>
          <div>输入 <span style={{ color: "oklch(0.85 0.12 35)" }}>{fmtK(hp.tIn)}</span></div>
          <div>输出 <span style={{ color: "#ccc" }}>{fmtK(hp.tOut)}</span>
            <span style={{ color: "var(--ink-4)", marginLeft: 6 }}>({outRatio}%)</span>
          </div>
          <div>合计 <span style={{ color: "#ccc" }}>{fmtK(hp.tIn + hp.tOut)}</span></div>
        </div>
      )}
    </div>
  );
}
