"use client";

/**
 * DetectorDrillDown —— /admin/detectors/[id] 单 detector drill-down
 *
 * 设计:面包屑 + 元信息卡(类似 P-4 run-meta)+ 4 KPI metrics-row +
 * 双栏(左 = 最近 IssueFeedback / 右 = 字典预览/类型说明)。
 */

import * as React from "react";
import Link from "next/link";

export interface DetectorDetail {
  id: string;
  detector_id: string;
  name: string;
  desc: string;
  llm: boolean;
  has_dict: boolean;
  dict_version: string | null;
  dict_updated_at: string | null;
  dict_updated_by: string | null;
  dict_size: number;
}

export interface FeedbackRow {
  id: string;
  issue_id: string;
  is_false_positive: boolean;
  note: string | null;
  created_at: string;
  user_name: string;
  user_email: string;
  run_id: string;
  run_filename: string;
}

interface Props {
  detail: DetectorDetail;
  feedbacks: FeedbackRow[];
  stats: { fp: number; tp: number; total_runs: number };
}

export function DetectorDrillDown({ detail, feedbacks, stats }: Props) {
  const fpRate = feedbacks.length > 0 ? (stats.fp / feedbacks.length) * 100 : 0;

  return (
    <div className="page">
      <div className="muted" style={{ fontSize: 11.5, marginBottom: 10 }}>
        <Link href="/admin/detectors" style={{ color: "var(--ink-3)" }}>Detector 健康度</Link>
        <span style={{ margin: "0 6px", color: "var(--ink-4)" }}>/</span>
        <span style={{ color: "var(--ink-2)" }}>{detail.id}</span>
      </div>

      <div className="page-head" style={{ alignItems: "flex-start" }}>
        <div className="run-meta">
          <div>
            <div className="file-line">
              <div className="ic">{detail.id}</div>
              <span>{detail.name}</span>
              {detail.llm ? (
                <span className="badge run" style={{ marginLeft: 8 }}>
                  <span className="d" />LLM
                </span>
              ) : (
                <span className="badge" style={{ marginLeft: 8 }}>
                  <span className="d" />字典
                </span>
              )}
            </div>
            <div className="meta-line">
              <span className="mono">{detail.detector_id}</span>
              {detail.dict_version && (
                <>
                  <span className="sep">·</span>
                  <span>字典 <b>{detail.dict_version}</b></span>
                </>
              )}
              {detail.dict_size > 0 && (
                <>
                  <span className="sep">·</span>
                  <span><b>{detail.dict_size}</b> 条</span>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="flex gap8">
          {detail.has_dict && (
            <Link href="/admin/dictionaries" className="btn">
              查看字典
            </Link>
          )}
        </div>
      </div>

      <div className="metrics-row" style={{ marginBottom: 16 }}>
        <div className="metric">
          <div className="lbl">30d 反馈总数</div>
          <div className="v">{feedbacks.length}</div>
          <div className="sub">IssueFeedback 记录</div>
        </div>
        <div className="metric">
          <div className="lbl">误报</div>
          <div className="v" style={stats.fp > 0 ? { color: "var(--high)" } : undefined}>{stats.fp}</div>
          <div className="sub">{fpRate.toFixed(1)}% of 反馈</div>
        </div>
        <div className="metric">
          <div className="lbl">真阳性</div>
          <div className="v" style={stats.tp > 0 ? { color: "var(--ok)" } : undefined}>{stats.tp}</div>
          <div className="sub">用户认为命中正确</div>
        </div>
        <div className="metric">
          <div className="lbl">参考 RUN</div>
          <div className="v">{stats.total_runs}</div>
          <div className="sub">30 天 completed 总数</div>
        </div>
      </div>

      <div className="detail-grid">
        {/* 左侧 IssueFeedback */}
        <div>
          <div className="section-title">最近 30 个用户反馈</div>
          {feedbacks.length === 0 ? (
            <div
              style={{
                padding: "32px 16px",
                textAlign: "center",
                color: "var(--ink-3)",
                background: "var(--panel)",
                border: "1px solid var(--line)",
                borderRadius: "var(--r-md)",
                fontSize: 12,
              }}
            >
              该 detector 30 天内无用户反馈。
            </div>
          ) : (
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th style={{ width: "16%" }}>时间</th>
                    <th style={{ width: "14%" }}>判定</th>
                    <th style={{ width: "20%" }}>用户</th>
                    <th style={{ width: "30%" }}>文件 / Note</th>
                    <th style={{ width: "20%" }}>Issue ID</th>
                  </tr>
                </thead>
                <tbody>
                  {feedbacks.map((f) => (
                    <tr key={f.id}>
                      <td className="mono-cell">{fmt(f.created_at)}</td>
                      <td>
                        {f.is_false_positive ? (
                          <span className="badge fail">
                            <span className="d" />误报
                          </span>
                        ) : (
                          <span className="badge ok">
                            <span className="d" />命中
                          </span>
                        )}
                      </td>
                      <td>
                        <div style={{ fontSize: 12.5 }}>{f.user_name}</div>
                        <div className="muted-2 mono" style={{ fontSize: 10.5 }}>{f.user_email}</div>
                      </td>
                      <td>
                        <Link href={`/admin/runlogs/${f.run_id}`} style={{ color: "var(--ink-2)" }}>
                          <div className="fname">
                            <span className="ic">DOC</span>
                            <span className="nm" title={f.run_filename}>
                              {f.run_filename}
                              {f.note && <small style={{ color: "var(--ink-3)" }}>{f.note}</small>}
                            </span>
                          </div>
                        </Link>
                      </td>
                      <td>
                        <span className="mono" style={{ fontSize: 10.5, color: "var(--ink-3)" }}>{f.issue_id}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* 右侧 detector 元数据 */}
        <div>
          <div className="section-title">关于该 detector</div>
          <div className="panel">
            <div style={{ fontSize: 12.5, color: "var(--ink-2)", lineHeight: 1.65, marginBottom: 14 }}>
              {detail.desc}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "8px 14px", fontSize: 12 }}>
              <div className="muted">类型</div>
              <div>{detail.llm ? "LLM 驱动" : "字典 + 规则"}</div>

              <div className="muted">Detector ID</div>
              <div className="mono">{detail.detector_id}</div>

              {detail.has_dict ? (
                <>
                  <div className="muted">字典版本</div>
                  <div>{detail.dict_version}</div>

                  <div className="muted">字典条目</div>
                  <div className="tnum">{detail.dict_size.toLocaleString()}</div>

                  {detail.dict_updated_at && (
                    <>
                      <div className="muted">最近更新</div>
                      <div>
                        <span className="mono" style={{ fontSize: 11.5 }}>{fmt(detail.dict_updated_at)}</span>
                        <span style={{ color: "var(--ink-3)" }}> · by {detail.dict_updated_by}</span>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <>
                  <div className="muted">字典</div>
                  <div className="muted-2">不需要(prompt-based)</div>
                </>
              )}
            </div>
          </div>

          <div
            className="panel"
            style={{
              marginTop: 12,
              background: "var(--accent-soft)",
              borderColor: "var(--accent-line)",
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--ink)", marginBottom: 6 }}>
              如何阅读
            </div>
            <div style={{ fontSize: 11.5, color: "var(--ink-2)", lineHeight: 1.65 }}>
              · 用户在报告页可以对每条 issue "标误报",反馈写入 IssueFeedback 表<br />
              · 误报率高 → 检查 detector 规则 / 字典是否过严<br />
              · 真阳性多 → detector 有效命中,值得保留
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function fmt(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  const today = new Date();
  const isToday = d.toDateString() === today.toDateString();
  if (isToday) return `今天 ${p(d.getHours())}:${p(d.getMinutes())}`;
  return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
