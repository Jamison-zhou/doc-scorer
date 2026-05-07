/**
 * AdminBrand —— /admin 左上角品牌区(Server Component)
 *
 * Atelier 版本:✦ mark + Fraunces wordmark + 斜体 admin 副标
 */

import * as React from "react";
import { AnimatedSparkle } from "@/components/ui/AnimatedSparkle";

export function AdminBrand() {
  return (
    <div className="brand" style={{
      background: "oklch(1 0 0 / 0.72)",
      backdropFilter: "blur(16px)",
      WebkitBackdropFilter: "blur(16px)",
      borderBottom: "1px solid var(--line)",
      borderRight: "1px solid var(--line)",
      gap: 6,
    }}>
      <AnimatedSparkle size={16} color="var(--terra)" />

      <span style={{ fontFamily: "var(--font-display)", fontSize: 15, fontWeight: 500, letterSpacing: "-0.02em" }}>
        doc-scorer
      </span>
      <span style={{ fontFamily: "var(--font-display)", fontStyle: "italic", fontSize: 12.5, color: "var(--ink-3)", fontWeight: 400 }}>
        admin
      </span>
    </div>
  );
}
