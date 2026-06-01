import {
  formatActiveLlmBaseUrl,
  formatActiveLlmParams,
} from "./settingsModel";
import type { SettingsActiveLlm } from "./settingsTypes";

interface ActiveLlmCardProps {
  activeLlm: SettingsActiveLlm | null;
}

export function ActiveLlmCard({ activeLlm }: ActiveLlmCardProps) {
  return (
    <>
      <div className="at-eyebrow" style={{ marginBottom: 10 }}>
        <span className="at-eyebrow-rule" />
        <span>当前启用的 AI 配置</span>
      </div>
      {activeLlm ? (
        <div className="at-card" style={{ padding: "18px 22px", marginBottom: 20 }}>
          <div style={{ display: "grid", gridTemplateColumns: "110px 1fr", gap: "10px 18px", fontSize: 13 }}>
            <InfoLabel>配置名称</InfoLabel>
            <span style={{ fontFamily: "var(--font-display)", fontSize: 18 }}>{activeLlm.name}</span>
            <InfoLabel>服务商</InfoLabel>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 12.5 }}>{activeLlm.provider}</span>
            <InfoLabel>模型</InfoLabel>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 12.5, color: "var(--terra)", fontWeight: 600 }}>
              {activeLlm.model}
            </span>
            <InfoLabel>接入地址</InfoLabel>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, color: "var(--ink-2)" }}>
              {formatActiveLlmBaseUrl(activeLlm.base_url)}
            </span>
            <InfoLabel>温度 / 超时</InfoLabel>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, color: "var(--ink-2)" }}>
              {formatActiveLlmParams(activeLlm)}
            </span>
          </div>
        </div>
      ) : (
        <div
          style={{
            marginBottom: 20,
            background: "var(--terra-soft)",
            border: "1px solid oklch(0.85 0.08 35)",
            borderRadius: "var(--r-md)",
            padding: "10px 16px",
            color: "var(--terra)",
            fontSize: 13,
          }}
        >
          没有启用中的 AI 配置。请到 AI 配置页创建并启用一条,否则检测无法运行。
        </div>
      )}
    </>
  );
}

function InfoLabel({ children }: { children: React.ReactNode }) {
  return (
    <span
      style={{
        fontFamily: "var(--font-mono)",
        fontSize: 10.5,
        color: "var(--ink-3)",
        letterSpacing: "0.14em",
        textTransform: "uppercase",
        paddingTop: 2,
      }}
    >
      {children}
    </span>
  );
}
