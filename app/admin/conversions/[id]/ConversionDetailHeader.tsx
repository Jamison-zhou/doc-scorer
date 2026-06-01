import Link from "next/link";
import {
  getConversionCreatedLabel,
  getConversionElapsedLabel,
  getConversionFileName,
  getConversionProjectTitle,
  getConversionRunHref,
} from "./conversionDetailModel";
import type { ConversionDetailRecord } from "./conversionDetailTypes";

interface ConversionDetailHeaderProps {
  conversion: ConversionDetailRecord;
}

export function ConversionDetailHeader({ conversion }: ConversionDetailHeaderProps) {
  const runHref = getConversionRunHref(conversion);
  const elapsedLabel = getConversionElapsedLabel(conversion);

  return (
    <header style={{ marginBottom: 18 }}>
      <h1
        style={{
          margin: "0 0 6px",
          fontFamily: "var(--font-display)",
          fontSize: 24,
          lineHeight: 1.25,
        }}
      >
        {getConversionProjectTitle(conversion)}
      </h1>
      <div
        className="mono"
        style={{
          fontSize: 12,
          color: "var(--ink-3)",
          display: "flex",
          flexWrap: "wrap",
          gap: "4px 14px",
        }}
      >
        <span>{getConversionFileName(conversion)}</span>
        {runHref && (
          <Link href={runHref} style={{ color: "var(--terra)", textDecoration: "none" }}>
            ← 关联检测记录
          </Link>
        )}
        <span>触发人 {conversion.user?.name ?? "-"}</span>
        <span>{getConversionCreatedLabel(conversion)}</span>
        {elapsedLabel && <span>{elapsedLabel}</span>}
      </div>
    </header>
  );
}
