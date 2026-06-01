import type { MaintenanceLogEntry } from "./maintenanceTypes";

interface MaintenanceLogViewProps {
  logs: MaintenanceLogEntry[];
}

export function MaintenanceLogView({ logs }: MaintenanceLogViewProps) {
  if (logs.length === 0) return null;

  return (
    <>
      <div className="at-eyebrow" style={{ marginTop: 24, marginBottom: 10 }}>
        <span className="at-eyebrow-rule" />
        <span>操作日志</span>
      </div>
      <div className="at-card" style={{ padding: "10px 16px" }}>
        {logs.map((entry, index) => (
          <div
            key={`${entry.t}-${index}`}
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 11.5,
              padding: "5px 0",
              color: entry.ok ? "var(--ink)" : "var(--terra)",
              borderTop: index > 0 ? "1px solid var(--line)" : "none",
            }}
          >
            <span style={{ color: "var(--ink-4)", marginRight: 12 }}>{entry.t}</span>
            {entry.msg}
          </div>
        ))}
      </div>
    </>
  );
}
