import Link from "next/link";
import { getConversionShortId } from "./conversionDetailModel";
import type { ConversionDetailRecord } from "./conversionDetailTypes";

interface ConversionDetailBreadcrumbProps {
  conversion: ConversionDetailRecord;
}

export function ConversionDetailBreadcrumb({ conversion }: ConversionDetailBreadcrumbProps) {
  return (
    <div className="at-eyebrow" style={{ marginBottom: 10 }}>
      <span className="at-eyebrow-rule" />
      <Link
        href="/admin/conversions"
        style={{
          color: "var(--terra)",
          textDecoration: "none",
          fontFamily: "var(--font-mono)",
          fontSize: 11,
        }}
      >
        需求转换
      </Link>
      <span style={{ color: "var(--ink-4)" }}>/</span>
      <span
        className="tnum"
        style={{ color: "var(--ink-2)", fontFamily: "var(--font-mono)", fontSize: 11 }}
      >
        {getConversionShortId(conversion.id)}
      </span>
    </div>
  );
}
