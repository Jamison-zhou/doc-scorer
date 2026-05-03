import * as React from "react";

/* ------------------------------------------------------------------ *
 * SeverityBadge —— 严重度标签(高/中/低)
 *  - 双通道传达:色圆点 + 中文(避免依赖单一颜色,符合 PRODUCT.md 可读性原则)
 *  - 配色用 design token(bad/warn/ink-mute),与全局 OKLCH 系一致
 * ------------------------------------------------------------------ */

type SeverityLevel = "high" | "mid" | "low";

interface SeverityBadgeProps {
  level: SeverityLevel;
  count?: number;
  size?: "sm" | "md";
  showLabel?: boolean;
}

const severityMap: Record<SeverityLevel, { dot: string; text: string; label: string }> = {
  high: { dot: "bg-bad", text: "text-bad", label: "高" },
  mid: { dot: "bg-warn", text: "text-warn", label: "中" },
  low: { dot: "bg-ink-mute", text: "text-ink-mute", label: "低" },
};

export function SeverityBadge({ level, count, size = "md", showLabel = true }: SeverityBadgeProps) {
  const m = severityMap[level];
  const dotSize = size === "sm" ? "w-1.5 h-1.5" : "w-2 h-2";
  const textSize = size === "sm" ? "text-xs" : "text-sm";
  return (
    <span className={["inline-flex items-center gap-1.5 font-medium", textSize].join(" ")}>
      <span className={[dotSize, m.dot, "rounded-full shrink-0"].join(" ")} />
      {showLabel && (
        <span className={m.text}>
          {m.label}
          {count !== undefined && (
            <span className="font-mono ml-0.5" data-tabular>
              {count}
            </span>
          )}
        </span>
      )}
    </span>
  );
}

/* ------------------------------------------------------------------ *
 * StatusBadge —— 检测状态标签(queued/running/completed/failed)
 *  - 用边框 + 浅底色,无阴影
 *  - completed 用 ok 绿,running 用 accent 暖色,failed 用 bad 红
 * ------------------------------------------------------------------ */

type StatusLevel = "queued" | "running" | "completed" | "failed";

interface StatusBadgeProps {
  status: StatusLevel;
}

const statusMap: Record<StatusLevel, { class: string; label: string }> = {
  queued: { class: "bg-surface-2 text-ink-soft border-rule", label: "已入队" },
  running: { class: "bg-accent-tint text-accent-deep border-accent/30", label: "检测中" },
  completed: { class: "bg-ok/10 text-ok border-ok/30", label: "已完成" },
  failed: { class: "bg-bad/10 text-bad border-bad/30", label: "失败" },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const m = statusMap[status];
  return (
    <span
      className={[
        "inline-flex items-center px-2.5 h-6 rounded-full text-xs font-medium border tracking-tight",
        m.class,
      ].join(" ")}
    >
      {m.label}
    </span>
  );
}

/* ------------------------------------------------------------------ *
 * DetectorBadge —— detector 标签(中文短名)
 *  - 用 mono 字体让 detector ID 视觉上跟 issue 描述区分
 *  - hover 显示英文 ID(便于开发/调试时辨识)
 * ------------------------------------------------------------------ */

const detectorLabels: Record<string, string> = {
  D1_numeric_consistency: "数值一致",
  D2_term_drift: "术语漂移",
  D3_closed_loop: "逻辑闭环",
  D4_vague_word: "模糊词",
  D5_boundary_handling: "边界处理",
  D6_device_spec: "设备规格",
  D7_platform_consistency: "平台一致",
  D10_empty_reason: "缺背景",
};

interface DetectorBadgeProps {
  detector: string;
}

export function DetectorBadge({ detector }: DetectorBadgeProps) {
  const label = detectorLabels[detector] ?? detector;
  return (
    <span
      title={detector}
      className="inline-flex items-center px-2 h-5 rounded-md text-xs font-mono bg-surface-2 text-ink-soft border border-rule whitespace-nowrap"
    >
      {label}
    </span>
  );
}
