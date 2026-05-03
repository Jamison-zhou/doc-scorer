"use client";

/**
 * ProgressView —— /detect/[id] status=queued/running 时的轮询页 (Phase 4 重写)
 *
 * 跟首页 Dropzone 进度态视觉一致:Spinner + 状态文字 + runId mono。
 * 用 design.css 的 .panel + 暖 cream 风,不演戏。
 */

import * as React from "react";
import { useRouter } from "next/navigation";

const POLL_INTERVAL_MS = 2000;
const STATUS_TEXT = {
  queued: "已入队,等待 worker…",
  running: "正在跑 8 个 detector,约 30 秒…",
} as const;

interface Props {
  runId: string;
  initialStatus: "queued" | "running";
}

export function ProgressView({ runId, initialStatus }: Props) {
  const router = useRouter();
  const [status, setStatus] = React.useState(initialStatus);

  React.useEffect(() => {
    let stopped = false;

    async function tick() {
      try {
        const res = await fetch(`/api/detect/${runId}`, { cache: "no-store" });
        if (stopped || !res.ok) return;
        const json = await res.json();
        if (json.status === "completed" || json.status === "failed") {
          stopped = true;
          router.refresh();
          return;
        }
        if (json.status === "running" && status !== "running") {
          setStatus("running");
        }
      } catch {
        // 网络抖动
      }
    }

    const id = setInterval(tick, POLL_INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [runId, router, status]);

  return (
    <main
      style={{
        maxWidth: 720,
        margin: "0 auto",
        padding: "64px 24px",
      }}
    >
      <div
        className="panel"
        style={{
          padding: "48px 32px",
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 16,
        }}
      >
        <div
          style={{
            width: 32,
            height: 32,
            border: "2px solid var(--line)",
            borderTopColor: "var(--ink)",
            borderRadius: "50%",
            animation: "ds-spin 0.8s linear infinite",
          }}
          role="progressbar"
          aria-label="处理中"
        />
        <div>
          <p style={{ fontSize: 14, fontWeight: 500, color: "var(--ink)", margin: 0 }}>
            {STATUS_TEXT[status]}
          </p>
          <p
            className="mono"
            style={{
              fontSize: 11,
              color: "var(--ink-3)",
              marginTop: 6,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {runId}
          </p>
        </div>
      </div>
    </main>
  );
}
