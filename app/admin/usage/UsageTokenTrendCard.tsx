import { TokenTrendChartClient } from "./TokenTrendChartClient";
import { calculateDailyOutputShare } from "./usageModel";
import type { UsageDailyTokenPoint } from "./usageTypes";

interface UsageTokenTrendCardProps {
  points: UsageDailyTokenPoint[];
}

export function UsageTokenTrendCard({ points }: UsageTokenTrendCardProps) {
  const outputShare = calculateDailyOutputShare(points);

  return (
    <div className="at-card" style={{ padding: "22px 26px 16px", marginBottom: 22 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14 }}>
        <div>
          <div className="at-card-eyebrow">TOKENS · 近 30 天用量趋势</div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 22, marginTop: 4 }}>
            输入为主，输出占{" "}
            <em style={{ color: "var(--terra)", fontStyle: "italic" }}>~{outputShare}%</em>
          </div>
        </div>
        <div
          style={{
            display: "flex",
            gap: 14,
            alignItems: "center",
            fontFamily: "var(--font-mono)",
            fontSize: 11,
            color: "var(--ink-3)",
          }}
        >
          <span>
            <i
              style={{
                display: "inline-block",
                width: 8,
                height: 8,
                background: "var(--terra)",
                borderRadius: 99,
                marginRight: 6,
                verticalAlign: "middle",
              }}
            />{" "}
            输入
          </span>
          <span>
            <i
              style={{
                display: "inline-block",
                width: 8,
                height: 8,
                background: "var(--ink-4)",
                borderRadius: 99,
                marginRight: 6,
                verticalAlign: "middle",
              }}
            />{" "}
            输出
          </span>
        </div>
      </div>
      <TokenTrendChartClient points={points} />
    </div>
  );
}
