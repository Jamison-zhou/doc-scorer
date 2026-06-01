export function SnapshotsEmptyState() {
  return (
    <div
      className="at-card"
      style={{
        textAlign: "center",
        padding: "40px 20px",
        color: "var(--ink-3)",
        fontFamily: "var(--font-mono)",
        fontSize: 12,
      }}
    >
      还没有快照 — 点 [+ 新建快照] 冻结当前配置
    </div>
  );
}
