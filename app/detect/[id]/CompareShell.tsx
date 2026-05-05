"use client";

/**
 * CompareShell —— SSR 下把 CompareView 包成 client 组件
 *
 * 服务端把 reports 数据通过 props 传下来,此 shell 控制展开/折叠状态。
 * 默认展开(有 compareWith 参数就一定是用户要看对比)。
 */

import * as React from "react";
import { CompareView } from "./CompareView";
import type { DetectionReport } from "@/lib/domain/types";

interface Props {
  currentRunId: string;
  currentFilename: string;
  currentCompletedAt: string;
  currentReport: DetectionReport;
  compareRunId: string;
  compareFilename: string;
  compareCompletedAt: string;
  compareReport: DetectionReport;
}

export function CompareShell(props: Props) {
  const [open, setOpen] = React.useState(true);

  if (!open) {
    return (
      <div
        style={{
          maxWidth: 1200,
          margin: "0 auto",
          padding: "0 24px 16px",
        }}
      >
        <button
          type="button"
          className="btn"
          onClick={() => setOpen(true)}
          style={{ fontSize: 12.5 }}
        >
          展开版本对比
        </button>
      </div>
    );
  }

  return (
    <div
      style={{
        maxWidth: 1200,
        margin: "0 auto",
        padding: "0 24px",
        borderTop: "1px solid var(--line)",
        marginTop: 24,
      }}
    >
      <CompareView
        {...props}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}
