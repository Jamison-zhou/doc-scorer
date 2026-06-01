import { getConversionErrorMessage } from "./conversionDetailModel";
import type { ConversionDetailRecord } from "./conversionDetailTypes";

interface ConversionStatusNoticeProps {
  conversion: ConversionDetailRecord;
}

export function ConversionStatusNotice({ conversion }: ConversionStatusNoticeProps) {
  if (conversion.status === "pending") {
    return (
      <div
        className="banner info"
        style={{
          padding: "16px 18px",
          border: "1px solid var(--line)",
          background: "var(--panel-2)",
          borderRadius: "var(--r-md)",
          fontSize: 13,
          color: "var(--ink-2)",
        }}
      >
        🔄 转换正在进行 — 请刷新页面查看结果 (LLM 通常需要 60-120 秒)。
      </div>
    );
  }

  if (conversion.status === "failed") {
    return (
      <div
        className="banner warn"
        style={{
          marginBottom: 14,
          padding: "12px 16px",
          background: "var(--terra-soft)",
          border: "1px solid oklch(0.85 0.08 35)",
          borderRadius: "var(--r-md)",
          color: "var(--terra)",
          fontSize: 13,
        }}
      >
        ✕ 转换失败:<span className="mono">{getConversionErrorMessage(conversion)}</span>
        <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--ink-2)" }}>
          可以点下方的 [🔄 重新生成] 按钮重试。
        </p>
      </div>
    );
  }

  return null;
}
