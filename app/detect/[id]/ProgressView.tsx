"use client";

/**
 * ProgressView —— 直接访问 /detect/[id] 但 status=queued/running 时显示
 *
 * 场景:用户从历史列表点了未完成的 run / 浏览器收藏 / 复制 URL 分享给同事。
 * 行为:每 2s 轮询 status,变 completed 就 router.refresh() 让 server page
 *      重新渲染 → 切到 ReportView。变 failed 也 refresh 切到 FailedView。
 *
 * 跟首页 Dropzone 的进度 UI 保持一致(教官式克制 + 旋转 spinner + 状态文字)。
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui";

const POLL_INTERVAL_MS = 2000;

const STATUS_TEXT = {
  queued: "已入队,等待 worker...",
  running: "正在跑 8 个 detector,约 30 秒...",
} as const;

interface ProgressViewProps {
  runId: string;
  initialStatus: "queued" | "running";
}

export function ProgressView({ runId, initialStatus }: ProgressViewProps) {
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
          router.refresh(); // server page 重新渲染,切到 ReportView/FailedView
          return;
        }
        if (json.status === "running" && status !== "running") {
          setStatus("running");
        }
      } catch {
        // 网络抖动,下次再来
      }
    }

    const id = setInterval(tick, POLL_INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [runId, router, status]);

  return (
    <main className="max-w-[1440px] mx-auto px-8 py-24">
      <div className="max-w-md mx-auto border border-dashed border-rule rounded-xl bg-surface-2 px-8 py-16 flex flex-col items-center gap-4 text-center">
        <Spinner size="lg" className="text-ink-soft" />
        <div>
          <p className="text-base font-medium text-ink tracking-tight">{STATUS_TEXT[status]}</p>
          <p className="text-xs text-ink-mute mt-1.5 font-mono" data-tabular>
            {runId}
          </p>
        </div>
      </div>
    </main>
  );
}
