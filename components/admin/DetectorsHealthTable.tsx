"use client";

/**
 * DetectorsHealthTable —— /admin/detectors 8 个 detector 健康度
 *
 * 每行展示 id / name / 类型 (LLM 或字典) / 字典版本 / 字典最近更新 / 30 天误报数。
 * 30 天命中数留 placeholder (要遍历 detection_report,需 background job)。
 * 行点击 → /admin/detectors/[id] drill-down。
 */

import * as React from "react";
import Link from "next/link";

export interface DetectorHealth {
  id: string;
  detector_id: string;
  name: string;
  desc: string;
  has_dict: boolean;
  llm: boolean;
  dict_version: string;
  dict_updated_at: string | null;
  dict_updated_by: string | null;
  fp_count_30d: number;
}

interface Props {
  rows: DetectorHealth[];
  runsContext: number;
}

export function DetectorsHealthTable({ rows, runsContext }: Props) {
  const totalFp = rows.reduce((s, r) => s + r.fp_count_30d, 0);
  const llmCount = rows.filter((r) => r.llm).length;
  const dictCount = rows.filter((r) => r.has_dict).length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">Detector 健康度</h1>
          <p className="page-sub">
            8 个 detector 的字典版本 · 30 天误报数 · 命中分布(命中聚合需 background job,Phase 4 placeholder)
          </p>
        </div>
      </div>

      <div className="metrics-row" style={{ marginBottom: 16 }}>
        <div className="metric">
          <div className="lbl">Detector 总数</div>
          <div className="v">{rows.length}</div>
          <div className="sub">{llmCount} LLM · {dictCount} 字典</div>
        </div>
        <div className="metric">
          <div className="lbl">30 天误报</div>
          <div className="v">{totalFp}</div>
          <div className="sub">IssueFeedback false_positive=true 聚合</div>
        </div>
        <div className="metric">
          <div className="lbl">参考 RUN 数</div>
          <div className="v">{runsContext}</div>
          <div className="sub">30 天 completed run 总数</div>
        </div>
        <div className="metric">
          <div className="lbl">命中聚合</div>
          <div className="v">—</div>
          <div className="sub">待 background job 实施</div>
        </div>
      </div>

      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th style={{ width: "8%" }}>ID</th>
              <th style={{ width: "20%" }}>名称</th>
              <th style={{ width: "30%" }}>说明</th>
              <th style={{ width: "10%" }}>类型</th>
              <th style={{ width: "12%" }}>字典版本</th>
              <th style={{ width: "10%" }}>30d 误报</th>
              <th style={{ width: "10%", textAlign: "right" }}> </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const fpRate = runsContext > 0 ? (r.fp_count_30d / runsContext) * 100 : 0;
              const fpDanger = fpRate > 30;
              return (
                <tr key={r.id} style={{ cursor: "pointer" }}>
                  <td>
                    <Link href={`/admin/detectors/${r.id}`} style={{ color: "var(--ink)", textDecoration: "none", fontWeight: 600 }}>
                      <span className="mono">{r.id}</span>
                    </Link>
                  </td>
                  <td>
                    <Link href={`/admin/detectors/${r.id}`} style={{ color: "var(--ink)", textDecoration: "none" }}>
                      <span style={{ fontWeight: 500 }}>{r.name}</span>
                    </Link>
                  </td>
                  <td>
                    <span className="muted" style={{ fontSize: 12 }}>{r.desc}</span>
                  </td>
                  <td>
                    {r.llm ? (
                      <span className="badge run">
                        <span className="d" />LLM
                      </span>
                    ) : (
                      <span className="badge">
                        <span className="d" />字典
                      </span>
                    )}
                  </td>
                  <td>
                    {r.has_dict ? (
                      <>
                        <div className="mono" style={{ fontSize: 12 }}>{r.dict_version}</div>
                        {r.dict_updated_at && (
                          <div className="muted-2 mono" style={{ fontSize: 10.5, marginTop: 2 }}>
                            {fmt(r.dict_updated_at)} · by {r.dict_updated_by}
                          </div>
                        )}
                      </>
                    ) : (
                      <span className="muted-2">—</span>
                    )}
                  </td>
                  <td>
                    <span
                      className="numcell tnum"
                      style={fpDanger ? { color: "var(--high)", fontWeight: 600 } : undefined}
                    >
                      {r.fp_count_30d}
                    </span>
                    {fpDanger && (
                      <span className="muted-2" style={{ fontSize: 10.5, marginLeft: 4 }}>
                        ({fpRate.toFixed(0)}%)
                      </span>
                    )}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <Link href={`/admin/detectors/${r.id}`} className="btn ghost sm">
                      查看
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="muted" style={{ fontSize: 11.5, marginTop: 14, lineHeight: 1.7 }}>
        · D1 / D3 是 LLM detector,无字典(prompt 内置在 lib/domain/detectors/)。<br />
        · D2 / D4 / D5 / D6 / D7 / D10 是字典 detector,字典内容在 P-5 字典维护页查看。<br />
        · 30 天误报数 = IssueFeedback.is_false_positive=true 在该 detector 上的累计;{">"}30% 标红警示。<br />
        · 30 天命中数 + 命中分布需要遍历每个 completed run 的 detection_report (大开销),由后台任务定时聚合(plan Task 27 实施)。
      </div>
    </div>
  );
}

function fmt(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
