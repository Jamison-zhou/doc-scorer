"use client";

import * as React from "react";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";

interface CandResp {
  candidates: {
    files_older_than_30d: number;
    traces_older_than_30d: number;
    login_attempts_older_than_30d: number;
    orphan_solutions: number;
  };
}

interface Action {
  key: "gc_files" | "purge_traces" | "purge_login_attempts" | "gc_orphan_solutions";
  label: string;
  desc: string;
  needsDays: boolean;
  candidateField: keyof CandResp["candidates"];
  danger?: boolean;
}

const ACTIONS: Action[] = [
  {
    key: "gc_files",
    label: "GC 老上传文件",
    desc: "把 N 天前的 UploadedFile 软删 (deleted_at = now)。不删 storage 物理文件,可恢复。",
    needsDays: true,
    candidateField: "files_older_than_30d",
  },
  {
    key: "purge_traces",
    label: "清旧 LLMCallTrace",
    desc: "硬删 N 天前的 LLM trace 记录。不可恢复。",
    needsDays: true,
    candidateField: "traces_older_than_30d",
    danger: true,
  },
  {
    key: "purge_login_attempts",
    label: "清旧登录尝试日志",
    desc: "硬删 N 天前的 LoginAttempt 记录。不可恢复。",
    needsDays: true,
    candidateField: "login_attempts_older_than_30d",
    danger: true,
  },
  {
    key: "gc_orphan_solutions",
    label: "GC 孤儿方案",
    desc: "硬删没关联到 case 的 Solution (异常残留)。不可恢复。",
    needsDays: false,
    candidateField: "orphan_solutions",
    danger: true,
  },
];

export function MaintenancePanel() {
  const { data, mutate } = useSWR<CandResp>("/api/admin/maintenance", swrFetcher, {
    revalidateOnFocus: false,
  });
  const [running, setRunning] = React.useState<string | null>(null);
  const [log, setLog] = React.useState<Array<{ t: string; msg: string; ok: boolean }>>([]);
  const [days, setDays] = React.useState(30);

  async function run(action: Action) {
    const candidate = data?.candidates[action.candidateField] ?? 0;
    if (candidate === 0) {
      addLog(`${action.label}: 无候选项`, true);
      return;
    }
    if (!confirm(`${action.label}\n\n${action.desc}\n\n候选: ${candidate} 条${action.needsDays ? ` (按 ${days} 天阈值)` : ""}\n\n确认执行?`)) return;

    setRunning(action.key);
    try {
      const res = await fetch("/api/admin/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: action.key, days }),
      });
      const j = (await res.json()) as { ok?: boolean; affected?: number; error?: string; message?: string };
      if (!res.ok) throw new Error(j.message ?? j.error ?? `HTTP ${res.status}`);
      addLog(`${action.label}: 处理 ${j.affected ?? 0} 条`, true);
      void mutate();
    } catch (e) {
      addLog(`${action.label} 失败: ${e instanceof Error ? e.message : "?"}`, false);
    } finally {
      setRunning(null);
    }
  }

  function addLog(msg: string, ok: boolean) {
    setLog((l) => [{ t: new Date().toLocaleTimeString(), msg, ok }, ...l].slice(0, 20));
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">维护</h1>
          <p className="page-sub">手动触发 GC / 清理操作。所有操作不可逆,请慎用。</p>
        </div>
        <div className="flex gap8" style={{ alignItems: "center" }}>
          <span className="muted" style={{ fontSize: 12 }}>清理阈值(天)</span>
          <input
            type="number" value={days}
            onChange={(e) => setDays(Math.max(1, Math.min(365, parseInt(e.target.value) || 30)))}
            style={{ width: 80, height: 32, padding: "0 10px", border: "1px solid var(--line)", borderRadius: "var(--r)", background: "var(--panel)", fontSize: 13, outline: "none" }}
          />
        </div>
      </div>

      <div style={{ display: "grid", gap: 12 }}>
        {ACTIONS.map((a) => {
          const cand = data?.candidates[a.candidateField] ?? 0;
          return (
            <div
              key={a.key}
              className="panel"
              style={{
                padding: "14px 18px",
                display: "flex", alignItems: "center", gap: 16,
                borderLeft: `3px solid ${a.danger ? "var(--high)" : "var(--accent-strong)"}`,
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{a.label}</div>
                <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>{a.desc}</div>
              </div>
              <div className="mono tnum" style={{ fontSize: 12, color: cand > 0 ? "var(--ink)" : "var(--ink-3)" }}>
                候选 {cand}
              </div>
              <button
                type="button"
                className={`btn ${a.danger ? "danger" : "primary"}`}
                disabled={running !== null || cand === 0}
                onClick={() => run(a)}
              >
                {running === a.key ? "处理中…" : "执行"}
              </button>
            </div>
          );
        })}
      </div>

      {log.length > 0 && (
        <>
          <div className="section-title" style={{ marginTop: 24 }}>操作日志</div>
          <div className="panel" style={{ padding: "10px 14px" }}>
            {log.map((l, i) => (
              <div key={i} style={{ fontSize: 12, padding: "4px 0", color: l.ok ? "var(--ink)" : "var(--high)" }}>
                <span className="mono muted-2" style={{ marginRight: 8 }}>{l.t}</span>
                {l.msg}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
