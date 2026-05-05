/**
 * 临时 stub — 依赖 Agent N 完成 RegionFilter / TimeRangePicker 组件后删除。
 *
 * 待 Agent N 完成后:
 *   1. 删除本文件
 *   2. 把 page.tsx 顶部的 import 改为:
 *      import { RegionFilter }    from "@/components/admin/RegionFilter";
 *      import { TimeRangePicker } from "@/components/admin/TimeRangePicker";
 */

// ── RegionFilter stub ─────────────────────────────────────────────────────────
// 真实组件签名 (预期 Agent N 提供):
//   RegionFilter({ current, lockedTo? }: { current: string; lockedTo?: string })

export function RegionFilter({ current, lockedTo }: { current?: string; lockedTo?: string }) {
  return (
    <div
      style={{
        padding: "4px 10px",
        border: "1px solid var(--line)",
        borderRadius: "var(--r-md)",
        fontSize: 13,
        color: "var(--ink-3)",
        background: "var(--panel)",
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        cursor: "not-allowed",
        userSelect: "none",
      }}
      title="等待 Agent N 完成 RegionFilter 组件"
    >
      <span>大区:</span>
      <span style={{ color: "var(--ink)" }}>{lockedTo ?? current ?? "全部"}</span>
      <span style={{ fontSize: 10, color: "var(--ink-4)" }}>[stub]</span>
    </div>
  );
}

// ── TimeRangePicker stub ──────────────────────────────────────────────────────
// 真实组件签名 (预期 Agent N 提供):
//   TimeRangePicker({ current }: { current: "week" | "month" | "quarter" })

export function TimeRangePicker({ current }: { current?: string }) {
  const LABELS: Record<string, string> = {
    week: "近 7 天",
    month: "近 30 天",
    quarter: "近 90 天",
  };
  return (
    <div
      style={{
        padding: "4px 10px",
        border: "1px solid var(--line)",
        borderRadius: "var(--r-md)",
        fontSize: 13,
        color: "var(--ink-3)",
        background: "var(--panel)",
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        cursor: "not-allowed",
        userSelect: "none",
      }}
      title="等待 Agent N 完成 TimeRangePicker 组件"
    >
      <span>时间范围:</span>
      <span style={{ color: "var(--ink)" }}>{LABELS[current ?? "month"] ?? current}</span>
      <span style={{ fontSize: 10, color: "var(--ink-4)" }}>[stub]</span>
    </div>
  );
}
