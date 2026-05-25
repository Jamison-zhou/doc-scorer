"use client";

/**
 * RunDetailTraces —— P-4 详情页右栏:LLM 调用 trace 列表
 *
 * 设计 .trace 卡片:序号 + provider/model/cached chip + duration;body 显示 prompt/response。
 * LLMCallTrace 实际无 provider/model/cached 字段,我们用 stage 标签替代;
 * body 优先显示 user_prompt(更长更有信息),response 折叠在底部"展开"按钮。
 */

import * as React from "react";

interface Trace {
  id: string;
  stage: string;
  seq: number | null;
  tokens_input: number;
  tokens_output: number;
  elapsed_ms: number;
  error: string | null;
  called_at: string;
  system_prompt: string;
  user_prompt: string;
  response: string;
}

interface Props {
  traces: Trace[];
  /** 数据库 trace 总数,超过 traces.length 时显示截断提示 */
  totalTraces?: number;
}

export function RunDetailTraces({ traces, totalTraces }: Props) {
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({});
  const totalIn = traces.reduce((s, t) => s + t.tokens_input, 0);
  const totalOut = traces.reduce((s, t) => s + t.tokens_output, 0);
  const truncated = totalTraces != null && totalTraces > traces.length;

  return (
    <>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontSize: 12,
          fontWeight: 600,
          color: "var(--ink)",
          padding: "4px 0 10px",
          borderBottom: "1px solid var(--line)",
          marginBottom: 10,
        }}
      >
        <span>AI 通话记录</span>
        <span className="muted tnum" style={{ fontWeight: 400 }}>
          {traces.length} 次调用 · {(totalIn / 1000).toFixed(1)}k 输入 · {(totalOut / 1000).toFixed(1)}k 输出
        </span>
        <button
          className="btn ghost sm"
          type="button"
          style={{ marginLeft: "auto" }}
          onClick={() => {
            const all = traces.length === Object.values(expanded).filter(Boolean).length;
            const next: Record<string, boolean> = {};
            traces.forEach((t) => (next[t.id] = !all));
            setExpanded(next);
          }}
        >
          {Object.values(expanded).every(Boolean) && traces.length > 0 ? "折叠全部" : "展开全部"}
        </button>
      </div>

      {traces.length === 0 ? (
        <div
          style={{
            padding: "24px 16px",
            textAlign: "center",
            color: "var(--ink-3)",
            background: "var(--panel-2)",
            border: "1px solid var(--line)",
            borderRadius: "var(--r-md)",
            fontSize: 12,
          }}
        >
          本次检测没有 AI 调用记录。
        </div>
      ) : (
        traces.map((t, idx) => (
          <TraceCard
            key={t.id}
            trace={t}
            seqNum={idx + 1}
            isExpanded={!!expanded[t.id]}
            onToggle={() => setExpanded((s) => ({ ...s, [t.id]: !s[t.id] }))}
          />
        ))
      )}

      {truncated && (
        <p className="mono" style={{ fontSize: 11, color: "var(--ink-4)", marginTop: 10, lineHeight: 1.5 }}>
          仅显示最早 {traces.length} 条 AI 调用 (共 {totalTraces} 条)。如需完整 trace 请联系研发导出。
        </p>
      )}
    </>
  );
}

function TraceCard({
  trace,
  seqNum,
  isExpanded,
  onToggle,
}: {
  trace: Trace;
  seqNum: number;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const dur = trace.elapsed_ms < 1000
    ? `${trace.elapsed_ms}ms`
    : `${(trace.elapsed_ms / 1000).toFixed(2)}s`;

  return (
    <div className="trace">
      <div className="top">
        <span className="seq">#{String(seqNum).padStart(2, "0")}</span>
        <span className="prov">{trace.stage}</span>
        {trace.seq != null && <span className="model">序号 {trace.seq}</span>}
        {trace.error && <span className="cached" style={{ background: "var(--high-soft)", color: "var(--high)" }}>报错</span>}
        <span className="dur">{dur}</span>
      </div>

      <div className="body">{trace.user_prompt || trace.system_prompt}</div>

      <div className="meta">
        <span>tokens <b>{trace.tokens_input}</b> 输入 / <b>{trace.tokens_output}</b> 输出</span>
        <span>类型 <b>提问</b></span>
        <button
          type="button"
          style={{ marginLeft: "auto", cursor: "pointer", color: "var(--ink)", background: "none", border: 0, padding: 0, font: "inherit" }}
          onClick={onToggle}
        >
          {isExpanded ? "收起 ↑" : "展开 AI 回复 →"}
        </button>
      </div>

      {isExpanded && (
        <>
          <div className="body out" style={{ marginTop: 8, maxHeight: 240 }}>
            {trace.response || "(无响应)"}
          </div>
          {trace.error && (
            <div
              className="banner warn"
              style={{ marginTop: 8, fontSize: 11.5 }}
            >
              <b>报错信息:</b>{" "}
              <span className="mono">{trace.error}</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
