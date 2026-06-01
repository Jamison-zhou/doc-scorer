import { formatUsageNumber, getUsageBucketMax } from "./usageModel";
import type { UsageStats } from "./usageTypes";

interface UsageTeamCardsProps {
  stats: UsageStats;
}

export function UsageTeamCards({ stats }: UsageTeamCardsProps) {
  const bucketMax = getUsageBucketMax(stats);

  return (
    <>
      <div className="at-deckle">
        <span className="at-deckle-ico">✦</span>
      </div>

      <div className="at-eyebrow" style={{ marginBottom: 10 }}>
        <span className="at-eyebrow-rule" />
        <span>团队聚合(本月 · 匿名)</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, alignItems: "start" }}>
        <div className="at-card" style={{ padding: "20px 24px" }}>
          <div className="at-card-eyebrow">团队规模与活跃</div>
          <StatRow label="总注册用户" value={formatUsageNumber(stats.totalUsers)} unit="人" />
          <StatRow label="本月活跃用户" value={formatUsageNumber(stats.activeUsers)} unit="人" />
          <p style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 12, lineHeight: 1.5, fontFamily: "var(--font-mono)" }}>
            活跃 = 本月有至少 1 次检测记录；不显示具体姓名。
          </p>
        </div>

        <div className="at-card" style={{ padding: "20px 24px" }}>
          <div className="at-card-eyebrow">团队人均用量(匿名聚合)</div>
          <StatRow label="人均检测次数" value={formatUsageNumber(stats.avgRuns)} unit="次/月" />
          <StatRow label="人均 token 消耗" value={formatUsageNumber(stats.avgTokens)} unit="tokens/月" />
          <p style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 12, lineHeight: 1.5, fontFamily: "var(--font-mono)" }}>
            行业参考：Grammarly Business 团队人均周写作约 3,500 字 / 周；
            Notion AI 团队人均月调用约 40-80 次。
          </p>
        </div>

        <div className="at-card" style={{ padding: "20px 24px" }}>
          <div className="at-card-eyebrow">本月用量分布(分桶 · 隐去身份)</div>
          <HBar label="0 次" value={stats.bucket0} max={bucketMax} color="var(--ink-4)" />
          <HBar label="1-5 次" value={stats.bucket1to5} max={bucketMax} color="var(--terra)" />
          <HBar label="5+ 次" value={stats.bucket5plus} max={bucketMax} color="var(--sage)" />
          <p style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 12, lineHeight: 1.5, fontFamily: "var(--font-mono)" }}>
            仅显示人数分布,不关联具体用户。
          </p>
        </div>
      </div>
    </>
  );
}

function HBar({
  label,
  value,
  max,
  color = "var(--terra)",
}: {
  label: string;
  value: number;
  max: number;
  color?: string;
}) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
      <div style={{ width: 52, fontSize: 12, color: "var(--ink-3)", flexShrink: 0, fontFamily: "var(--font-mono)" }}>
        {label}
      </div>
      <div
        style={{
          flex: 1,
          background: "var(--paper-3)",
          borderRadius: 99,
          height: 8,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            background: color,
            borderRadius: 99,
            transition: "width 0.3s",
          }}
        />
      </div>
      <div
        className="mono tnum"
        style={{ width: 28, textAlign: "right", fontSize: 13, color: "var(--ink)", fontFamily: "var(--font-display)" }}
      >
        {value}
      </div>
    </div>
  );
}

function StatRow({
  label,
  value,
  unit,
}: {
  label: string;
  value: string;
  unit?: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        marginBottom: 10,
        paddingBottom: 8,
        borderBottom: "1px solid var(--line)",
      }}
    >
      <span style={{ fontSize: 12.5, color: "var(--ink-2)" }}>{label}</span>
      <span
        style={{
          fontFamily: "var(--font-display)",
          fontSize: 22,
          lineHeight: 1,
          fontVariantNumeric: "tabular-nums",
          color: "var(--terra)",
        }}
      >
        {value}
        {unit && (
          <small style={{ marginLeft: 4, fontSize: 11, color: "var(--ink-3)", fontFamily: "var(--font-mono)" }}>
            {unit}
          </small>
        )}
      </span>
    </div>
  );
}
