"use client";

/**
 * CompareShell —— SSR 下把 CompareView 包成 client 组件 · Atelier Wave 2B
 */

import * as React from "react";
import { CompareView } from "./CompareView";
import type { DetectionReport } from "@/lib/domain/types";

interface Props {
  currentRunId: string;
  currentFilename: string;
  currentCompletedAt: string;
  currentReport: DetectionReport;
  currentHolistic?: import("@/lib/domain/detectors/d0_holisticReview").HolisticReviewReport | null;
  compareRunId: string;
  compareFilename: string;
  compareCompletedAt: string;
  compareReport: DetectionReport;
  compareHolistic?: import("@/lib/domain/detectors/d0_holisticReview").HolisticReviewReport | null;
}

export function CompareShell(props: Props) {
  const [open, setOpen] = React.useState(true);

  if (!open) {
    return (
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px 16px" }}>
        <button
          type="button"
          className="at-btn"
          onClick={() => setOpen(true)}
          style={{ fontSize: 12.5 }}
        >
          展开版本对比 <span className="at-btn-arrow">→</span>
        </button>
      </div>
    );
  }

  return (
    <div
      style={{
        maxWidth: 1200,
        margin: "24px auto 0",
        padding: "0 24px",
        borderTop: "1px solid var(--line)",
      }}
    >
      {/* section header */}
      <div style={{
        display: "flex", alignItems: "center", gap: 12,
        padding: "20px 0 16px",
        justifyContent: "space-between",
      }}>
        <div className="at-eyebrow">
          <span className="at-eyebrow-rule" />
          <span>VERSION COMPARE · 版本对比</span>
        </div>
        <button
          type="button"
          className="at-btn"
          onClick={() => setOpen(false)}
          style={{ fontSize: 12 }}
        >
          收起
        </button>
      </div>
      <CompareView
        {...props}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}
