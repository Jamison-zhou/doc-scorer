import type { ScoreBreakdown } from "@/lib/domain/scoring";

export function ScoreDial({
  score,
  grade,
  breakdown,
  totalIssues,
  highCount,
  midCount,
  lowCount,
}: {
  score: number | null;
  grade: string | null;
  breakdown: ScoreBreakdown["breakdown"] | null;
  totalIssues: number;
  highCount: number;
  midCount: number;
  lowCount: number;
}) {
  const fillPct = score !== null
    ? score
    : Math.max(0, Math.min(100, 100 - (highCount * 8 + midCount * 3 + lowCount * 1)));

  const R = 84;
  const C = 2 * Math.PI * R;
  const dash = (fillPct / 100) * C;

  const arcColor: string = (() => {
    if (grade === "A") return "oklch(0.55 0.12 175)";
    if (grade === "B") return "url(#at-dial-grad-b)";
    if (grade === "C") return "var(--terra)";
    if (grade === "D") return "oklch(0.42 0.18 30)";
    return "url(#at-dial-grad)";
  })();

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ position: "relative", width: 200, height: 200 }}>
        <svg viewBox="0 0 200 200" width={200} height={200}>
          <defs>
            <linearGradient id="at-dial-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="oklch(0.65 0.16 35)" />
              <stop offset="100%" stopColor="oklch(0.50 0.18 25)" />
            </linearGradient>
            <linearGradient id="at-dial-grad-b" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="oklch(0.55 0.12 175)" />
              <stop offset="100%" stopColor="oklch(0.55 0.16 35)" />
            </linearGradient>
            <filter id="at-dial-glow">
              <feGaussianBlur stdDeviation="3" />
            </filter>
          </defs>
          <circle cx="100" cy="100" r={R} fill="none" stroke="oklch(0.92 0.012 75)" strokeWidth="12" />
          <circle
            cx="100" cy="100" r={R}
            fill="none"
            stroke={arcColor}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={`${dash} ${C}`}
            transform="rotate(-90 100 100)"
            filter="url(#at-dial-glow)"
          />
        </svg>
        <div style={{
          position: "absolute", inset: 0,
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          fontFamily: "var(--font-display)",
        }}>
          {score !== null ? (
            <>
              <div style={{
                fontSize: 66, lineHeight: 1, fontWeight: 400, letterSpacing: "-0.04em",
                fontVariantNumeric: "tabular-nums", color: "var(--ink)",
              }}>{score}</div>
              <div style={{
                fontSize: 13, color: "var(--ink-3)", marginTop: 2,
                fontFamily: "var(--font-sans)", fontStyle: "normal", letterSpacing: "0.04em",
              }}>/100</div>
              {grade !== null && (
                <div style={{
                  fontSize: 22, fontStyle: "italic", color:
                    grade === "A" ? "oklch(0.55 0.12 175)"
                    : grade === "B" ? "oklch(0.55 0.14 60)"
                    : grade === "D" ? "oklch(0.42 0.18 30)"
                    : "var(--terra)",
                  marginTop: 4, lineHeight: 1,
                }}>{grade} 级</div>
              )}
            </>
          ) : (
            <>
              <div style={{
                fontSize: 72, lineHeight: 1, fontWeight: 400, letterSpacing: "-0.04em",
                fontVariantNumeric: "tabular-nums", color: "var(--ink)",
              }}>{totalIssues}</div>
              <div style={{
                fontSize: 13, color: "var(--ink-3)", marginTop: 4,
                fontFamily: "var(--font-sans)", fontStyle: "normal", letterSpacing: "0.04em",
              }}>项问题</div>
              {grade !== null && (
                <div style={{
                  fontSize: 22, fontStyle: "italic", color: "var(--terra)",
                  marginTop: 6, lineHeight: 1,
                }}>{grade} 级</div>
              )}
            </>
          )}
        </div>
      </div>

      {score !== null && grade === null && (
        <div style={{
          marginTop: 8, fontSize: 11.5, color: "var(--terra)",
          background: "var(--terra-soft)",
          border: "1px solid oklch(0.86 0.06 30)",
          borderRadius: "var(--r-md)", padding: "5px 10px",
          textAlign: "center",
        }}>
          综述模型未生成报告,仅显示数值检测结果
        </div>
      )}

      {breakdown && grade !== null && (
        <>
          <div style={{
            marginTop: 14, fontFamily: "var(--font-mono)", fontSize: 11.5,
            color: "var(--ink-3)", letterSpacing: "0.02em", textAlign: "center",
          }}>
            质量 {breakdown.quality} − 完整度 {breakdown.completenessPenalty}{" "}
            {breakdown.adjust >= 0 ? "+" : "−"} LLM {Math.abs(breakdown.adjust)}
          </div>
          <div style={{
            marginTop: 4, fontFamily: "var(--font-mono)", fontSize: 11,
            color: "var(--ink-3)", letterSpacing: "0.02em", textAlign: "center", opacity: 0.7,
          }}>
            每需求加权缺陷 {breakdown.WDD}
            {breakdown.densityDisabled && " · 未识别需求分组"}
          </div>
        </>
      )}
    </div>
  );
}

export function BreakdownBar({
  label, value, maxVal, cls,
}: {
  label: string;
  value: number;
  maxVal: number;
  cls: "high" | "mid" | "low";
}) {
  const pct = maxVal > 0 ? Math.round((value / maxVal) * 100) : 0;
  const bg =
    cls === "high" ? "linear-gradient(90deg, var(--terra), oklch(0.62 0.14 38))"
    : cls === "mid" ? "linear-gradient(90deg, oklch(0.72 0.14 80), oklch(0.78 0.12 70))"
    : "linear-gradient(90deg, var(--sage), oklch(0.58 0.07 175))";

  return (
    <div style={{ display: "grid", gridTemplateColumns: "64px 1fr 44px", gap: 12, alignItems: "center" }}>
      <span style={{ fontSize: 13, color: "var(--ink-2)", fontWeight: 500 }}>{label}</span>
      <span style={{
        height: 10, borderRadius: 99,
        background: "oklch(0.93 0.01 280)",
        overflow: "hidden",
        boxShadow: "inset 0 1px 2px oklch(0.20 0.04 280 / 0.06)",
      }}>
        <span style={{
          display: "block", height: "100%", borderRadius: 99,
          width: `${pct}%`,
          background: bg,
          transition: "width 600ms cubic-bezier(0.4,0,0.2,1)",
        }} />
      </span>
      <span style={{
        textAlign: "right", fontFamily: "var(--font-display)", fontSize: 20,
        fontVariantNumeric: "tabular-nums", color: "var(--ink)",
      }}>{value}</span>
    </div>
  );
}
