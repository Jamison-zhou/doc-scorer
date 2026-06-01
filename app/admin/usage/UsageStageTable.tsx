import { formatUsageNumber, getStageMeta } from "./usageModel";
import type { UsageStageAggregate } from "./usageTypes";

interface UsageStageTableProps {
  stages: UsageStageAggregate[];
}

export function UsageStageTable({ stages }: UsageStageTableProps) {
  return (
    <>
      <div className="at-eyebrow" style={{ marginBottom: 10 }}>
        <span className="at-eyebrow-rule" />
        <span>按检测阶段统计(近 30 天)</span>
      </div>
      <div className="at-card table-wrap" style={{ padding: 0, overflow: "hidden", marginBottom: 22 }}>
        <table className="at-tbl tbl">
          <thead>
            <tr>
              <th>阶段 · 这一步在做什么</th>
              <th style={{ textAlign: "right" }}>调用次数</th>
              <th style={{ textAlign: "right" }}>输入 tokens</th>
              <th style={{ textAlign: "right" }}>输出 tokens</th>
            </tr>
          </thead>
          <tbody>
            {stages.length === 0 ? (
              <tr>
                <td colSpan={4} style={{ textAlign: "center", padding: 32, color: "var(--ink-3)" }}>
                  近 30 天没有数据
                </td>
              </tr>
            ) : (
              stages.map((stage) => {
                const meta = getStageMeta(stage.stage);
                return (
                  <tr key={stage.stage}>
                    <td>
                      <div
                        style={{
                          fontFamily: "var(--font-display)",
                          fontSize: 16,
                          fontWeight: 400,
                          color: "var(--ink)",
                        }}
                      >
                        {meta.name}
                      </div>
                      <div
                        style={{
                          fontFamily: "var(--font-mono)",
                          fontSize: 10.5,
                          color: "var(--ink-3)",
                          marginTop: 2,
                        }}
                      >
                        {meta.hint}
                      </div>
                    </td>
                    <td className="mono tnum" style={{ textAlign: "right", fontFamily: "var(--font-mono)", fontSize: 13 }}>
                      {formatUsageNumber(stage._count._all)}
                    </td>
                    <td className="mono tnum" style={{ textAlign: "right", fontFamily: "var(--font-mono)", fontSize: 13 }}>
                      {formatUsageNumber(stage._sum.tokens_input)}
                    </td>
                    <td className="mono tnum" style={{ textAlign: "right", fontFamily: "var(--font-mono)", fontSize: 13 }}>
                      {formatUsageNumber(stage._sum.tokens_output)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
