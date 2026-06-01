import { formatSettingsCount } from "./settingsModel";
import type { SettingsInfo } from "./settingsTypes";

interface SettingsKpiStripProps {
  info: SettingsInfo;
}

export function SettingsKpiStrip({ info }: SettingsKpiStripProps) {
  const items = [
    { label: "用户数", num: info.userCount },
    { label: "检测记录数", num: info.runCount },
    { label: "项目案例数", num: info.caseCount },
    { label: "AI 配置数", num: info.llmCfgCount },
  ];

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 22 }}>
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
              color: "var(--terra)",
            }}
          >
            {formatSettingsCount(item.num)}
          </div>
        </div>
      ))}
    </div>
  );
}
