import { formatUsageNumber } from "./usageModel";
import type { UsageStats } from "./usageTypes";

interface UsageKpiStripProps {
  stats: UsageStats;
}

export function UsageKpiStrip({ stats }: UsageKpiStripProps) {
  const tokensInput = Number(stats.total30._sum.tokens_input ?? 0);
  const tokensOutput = Number(stats.total30._sum.tokens_output ?? 0);
  const items = [
    { label: "近 30 天 AI 调用", num: formatUsageNumber(stats.total30._count._all), unit: "次", color: "var(--terra)" },
    { label: "近 30 天输入 tokens", num: formatUsageNumber(tokensInput), unit: "", color: "var(--ink)" },
    { label: "近 30 天输出 tokens", num: formatUsageNumber(tokensOutput), unit: "", color: "var(--ink)" },
  ];

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 22 }}>
      {items.map((item) => (
        <div key={item.label} className="at-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="at-card-eyebrow">{item.label}</div>
          <div
            style={{
              fontFamily: "var(--font-display)",
              fontSize: 44,
              lineHeight: 1,
              letterSpacing: "-0.02em",
              fontVariantNumeric: "tabular-nums",
              color: item.color,
            }}
          >
            {item.num}
            {item.unit && (
              <span style={{ fontSize: 16, color: "var(--ink-3)", marginLeft: 4, fontStyle: "italic" }}>
                {item.unit}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
