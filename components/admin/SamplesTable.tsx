import {
  formatSampleUploadedAt,
  getSampleEmptyMessage,
} from "./samplesPanelModel";
import { SAMPLES_PANEL_ICONS } from "./SamplesPanelIcons";
import type { SampleCategoryKey, SampleRow } from "./samplesPanelTypes";

interface SamplesTableProps {
  rows: SampleRow[];
  filtered: SampleRow[];
  selected: SampleCategoryKey;
}

export function SamplesTable({ rows, filtered, selected }: SamplesTableProps) {
  return (
    <div className="at-card table-wrap" style={{ padding: 0, overflow: "hidden" }}>
      <table className="at-tbl tbl">
        <thead>
          <tr>
            <th style={{ width: "30%" }}>样本名</th>
            <th style={{ width: "16%" }}>分类</th>
            <th style={{ width: "12%" }}>期望问题数</th>
            <th style={{ width: "16%" }}>上传者</th>
            <th style={{ width: "16%" }} className="sortable sorted">上传时间<span className="s">↓</span></th>
            <th style={{ width: "10%", textAlign: "right" }}> </th>
          </tr>
        </thead>
        <tbody>
          {filtered.length === 0 && (
            <tr>
              <td colSpan={6} style={{ textAlign: "center", color: "var(--ink-3)", padding: "32px 8px" }}>
                {getSampleEmptyMessage(rows, selected)}
              </td>
            </tr>
          )}
          {filtered.map((sample) => (
            <tr key={sample.id}>
              <td>
                <div className="fname">
                  <span className="ic">DOC</span>
                  <span className="nm" title={sample.name}>
                    {sample.name}
                    <small>{sample.storage_path}</small>
                  </span>
                </div>
              </td>
              <td>
                <span className="badge">{sample.category}</span>
              </td>
              <td>
                <span className="numcell tnum">{sample.expected_issues_count}</span>
              </td>
              <td className="mono-cell">{sample.uploaded_by}</td>
              <td className="mono-cell">{formatSampleUploadedAt(sample.uploaded_at)}</td>
              <td>
                <div className="row-acts" style={{ opacity: 0.4 }}>
                  <button className="ic" type="button" disabled title="待实施">
                    {SAMPLES_PANEL_ICONS.refresh}
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
