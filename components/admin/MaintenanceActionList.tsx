import { getCandidateCount } from "./maintenanceModel";
import type { MaintenanceAction, MaintenanceCandidates } from "./maintenanceTypes";

interface MaintenanceActionListProps {
  actions: MaintenanceAction[];
  candidates: MaintenanceCandidates | undefined;
  running: MaintenanceAction["key"] | null;
  onRun: (action: MaintenanceAction) => void;
}

export function MaintenanceActionList({
  actions,
  candidates,
  running,
  onRun,
}: MaintenanceActionListProps) {
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {actions.map((action) => {
        const candidate = getCandidateCount(candidates, action);

        return (
          <div
            key={action.key}
            className="at-card"
            style={{
              padding: "16px 20px",
              display: "flex",
              alignItems: "center",
              gap: 16,
              borderLeft: action.danger ? "3px solid var(--terra)" : "3px solid var(--sage)",
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 17,
                  fontWeight: 400,
                  color: action.danger ? "var(--terra)" : "var(--ink)",
                }}
              >
                {action.label}
              </div>
              <div
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: 11,
                  color: "var(--ink-3)",
                  marginTop: 4,
                  lineHeight: 1.5,
                }}
              >
                {action.desc}
              </div>
            </div>
            <div
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: 12,
                color: candidate > 0 ? "var(--terra)" : "var(--ink-3)",
                textAlign: "right",
                flexShrink: 0,
              }}
            >
              {candidate > 0 ? (
                <span
                  style={{
                    background: "var(--terra-soft)",
                    borderRadius: 999,
                    padding: "4px 12px",
                    border: "1px solid oklch(0.85 0.08 35)",
                  }}
                >
                  待处理 {candidate} 条
                </span>
              ) : (
                "无需处理"
              )}
            </div>
            <button
              type="button"
              className={`btn at-btn ${action.danger ? "at-btn-solid danger" : "primary"}`}
              style={
                action.danger
                  ? { background: "var(--terra)", borderColor: "var(--terra)", color: "oklch(1 0 0)" }
                  : {}
              }
              disabled={running !== null || candidate === 0}
              onClick={() => onRun(action)}
            >
              {running === action.key ? "处理中…" : action.danger ? "立即彻底删除" : "立即清理"}
            </button>
          </div>
        );
      })}
    </div>
  );
}
