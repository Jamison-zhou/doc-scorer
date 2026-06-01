import { isMutedEnvValue } from "./settingsModel";
import type { SettingsEnv } from "./settingsTypes";

interface SettingsEnvTableProps {
  env: SettingsEnv;
}

export function SettingsEnvTable({ env }: SettingsEnvTableProps) {
  return (
    <>
      <div className="at-eyebrow" style={{ marginBottom: 10 }}>
        <span className="at-eyebrow-rule" />
        <span>环境变量(只读)</span>
      </div>
      <div className="at-card table-wrap" style={{ padding: 0, overflow: "hidden", marginBottom: 20 }}>
        <table className="at-tbl tbl">
          <thead>
            <tr>
              <th style={{ width: "30%" }}>变量名</th>
              <th>当前值</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(env).map(([key, value]) => (
              <tr key={key}>
                <td style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, color: "var(--ink-2)" }}>
                  {key}
                </td>
                <td
                  style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: 11.5,
                    color: isMutedEnvValue(value) ? "var(--ink-3)" : "var(--terra)",
                  }}
                >
                  {value}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
