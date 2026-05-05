/**
 * /admin/overview 局部组件
 *
 * (RegionFilter 已废弃 — 大区运营模块全删, /admin/overview 不再按大区筛选.
 *  TimeRangePicker 暂保留本地 stub, 后续可改用 components/admin/TimeRangePicker)
 */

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
        userSelect: "none",
      }}
    >
      <span>时间范围:</span>
      <span style={{ color: "var(--ink)" }}>{LABELS[current ?? "month"] ?? current}</span>
    </div>
  );
}
