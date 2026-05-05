"use client";

import * as React from "react";

interface DayPoint { day: string; count: number; }

export function ThroughputChartClient({ days, max }: { days: DayPoint[]; max: number }) {
  const W = 720, H = 180, PAD_B = 20;
  const chartH = H - PAD_B;
  const n = days.length;
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);
  const svgRef = React.useRef<SVGSVGElement>(null);

  const pts = days.map((d, i) => ({
    x: n <= 1 ? W / 2 : (i / (n - 1)) * W,
    y: chartH - (d.count / Math.max(max, 1)) * (chartH - 10),
    count: d.count,
  }));

  const linePath = pts.map((p, i) => `${i ? "L" : "M"} ${p.x} ${p.y}`).join(" ");
  const areaPath = `${linePath} L ${W} ${chartH} L 0 ${chartH} Z`;

  const peakIdx = pts.reduce((best, p, i) => (p.count > (pts[best]?.count ?? 0) ? i : best), 0);
  const peak = pts[peakIdx];

  const lastIdx = n - 1;
  const tickIdxSet = new Set([0, Math.min(7, lastIdx), Math.min(14, lastIdx), Math.min(21, lastIdx), lastIdx]);
  const ticks = [...tickIdxSet].filter((i) => i < n);
  const gridLines = [0, 1, 2, 3, 4].map((i) => 10 + (i / 4) * (chartH - 10));

  function handleMouseMove(e: React.MouseEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!svg || n < 2) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    let closest = 0;
    let minDist = Infinity;
    pts.forEach((p, i) => {
      const d = Math.abs(p.x - relX);
      if (d < minDist) { minDist = d; closest = i; }
    });
    setHoverIdx(closest);
  }

  const hoverPt = hoverIdx !== null ? pts[hoverIdx] : null;
  const hoverDay = hoverIdx !== null ? days[hoverIdx] : null;

  return (
    <div style={{ position: "relative" }}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: "100%", height: "auto", display: "block", cursor: "crosshair" }}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="at-area-admin" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="oklch(0.55 0.16 35 / 0.28)" />
            <stop offset="100%" stopColor="oklch(0.55 0.16 35 / 0)" />
          </linearGradient>
        </defs>
        {gridLines.map((y, i) => (
          <line key={i} x1="0" x2={W} y1={y} y2={y}
            stroke="oklch(0.86 0.02 75)" strokeWidth="1"
            strokeDasharray={i === gridLines.length - 1 ? "0" : "2 4"} />
        ))}
        {n > 1 && <path d={areaPath} fill="url(#at-area-admin)" />}
        {n > 1 && <path d={linePath} fill="none" stroke="var(--terra)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />}
        {peak && peak.count > 0 && hoverIdx !== peakIdx && (
          <>
            <circle cx={peak.x} cy={peak.y} r="6" fill="var(--terra)" />
            <circle cx={peak.x} cy={peak.y} r="11" fill="oklch(0.55 0.16 35 / 0.18)" />
            <text x={peak.x} y={peak.y - 14} textAnchor="middle" fontSize="11" fontFamily='"JetBrains Mono", monospace' fill="var(--ink)">
              peak · {peak.count}
            </text>
          </>
        )}
        {ticks.map((i) => (
          <text key={i} x={pts[i]?.x ?? 0} y={H - 2} fontSize="11" fontFamily='"JetBrains Mono", monospace' fill="var(--ink-3)" textAnchor="middle">
            {days[i]?.day ?? ""}
          </text>
        ))}
        {/* hover 竖线 + 高亮点 */}
        {hoverPt && (
          <>
            <line x1={hoverPt.x} x2={hoverPt.x} y1={10} y2={chartH}
              stroke="var(--ink-3)" strokeWidth="1" strokeDasharray="3 3" />
            <circle cx={hoverPt.x} cy={hoverPt.y} r="5" fill="var(--terra)" stroke="white" strokeWidth="2" />
          </>
        )}
      </svg>
      {/* Tooltip */}
      {hoverPt && hoverDay && (
        <div style={{
          position: "absolute",
          top: 8,
          left: `clamp(0px, calc(${(hoverPt.x / W) * 100}% - 64px), calc(100% - 128px))`,
          background: "var(--ink)",
          color: "white",
          borderRadius: 8,
          padding: "6px 10px",
          fontSize: 12,
          fontFamily: "var(--font-mono)",
          pointerEvents: "none",
          whiteSpace: "nowrap",
          boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
          zIndex: 10,
        }}>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>{hoverDay.day}</div>
          <div>检测量 <span style={{ color: "oklch(0.85 0.12 35)" }}>{hoverDay.count}</span> 次</div>
        </div>
      )}
    </div>
  );
}
