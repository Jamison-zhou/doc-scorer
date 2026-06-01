import { buildSampleKpis } from "./samplesPanelModel";
import type { SampleCategory, SampleRow } from "./samplesPanelTypes";

interface SamplesKpiStripProps {
  rows: SampleRow[];
  categories: SampleCategory[];
}

export function SamplesKpiStrip({ rows, categories }: SamplesKpiStripProps) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 16 }}>
      {buildSampleKpis(rows, categories).map((kpi) => (
        <div key={kpi.label} className="at-card" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div className="at-card-eyebrow">{kpi.label}</div>
          <div
            style={{
              fontFamily: "var(--font-display)",
              fontSize: 36,
              lineHeight: 1,
              letterSpacing: "-0.02em",
              color: "var(--terra)",
            }}
          >
            {kpi.value}
          </div>
          <div style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, color: "var(--ink-3)" }}>
            {kpi.sub}
          </div>
        </div>
      ))}
    </div>
  );
}
