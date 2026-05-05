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
    label: "清理过期文档",
    desc: "把 N 天前的上传文档标记为已删除(实际文件保留,可恢复)。",
    needsDays: true,
    candidateField: "files_older_than_30d",
  },
  {
    key: "purge_traces",
    label: "清理 AI 通话记录(彻底删,不可恢复)",
    desc: "彻底删除 N 天前的 AI 模型通话记录,释放数据库空间。一旦删除无法恢复。",
    needsDays: true,
    candidateField: "traces_older_than_30d",
    danger: true,
  },
  {
    key: "purge_login_attempts",
    label: "清理登录尝试记录(彻底删,不可恢复)",
    desc: "彻底删除 N 天前的登录尝试日志(包含成功 / 失败 / 锁定记录)。一旦删除无法恢复。",
    needsDays: true,
    candidateField: "login_attempts_older_than_30d",
    danger: true,
  },
  {
    key: "gc_orphan_solutions",
    label: "清理孤儿方案(彻底删,不可恢复)",
    desc: "彻底删除没关联到任何项目案例的方案记录(异常残留)。一旦删除无法恢复。",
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
      addLog(`${action.label}:没有需要处理的`, true);
      return;
    }
    // 第一次 confirm: 概览
    if (!confirm(`${action.label}\n\n${action.desc}\n\n待处理:${candidate} 条${action.needsDays ? `(按 ${days} 天阈值)` : ""}\n\n确认执行?`)) return;

    // 第二次 confirm: 强制输入 DELETE 防误操作
    const typed = window.prompt(
      `⚠️ 二次确认\n\n本操作不可恢复,将影响 ${candidate} 条记录。\n\n请输入 DELETE 确认执行:`,
      "",
    );
    if (typed !== "DELETE") {
      addLog(`${action.label}:已取消(二次确认未通过)`, false);
      return;
    }

    setRunning(action.key);
    try {
      const res = await fetch("/api/admin/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // 后端 #25: confirm: true 必传,缺则 400
        body: JSON.stringify({ action: action.key, days, confirm: true }),
      });
      const j = (await res.json()) as { ok?: boolean; affected?: number; error?: string; message?: string };
      if (!res.ok) throw new Error(j.message ?? j.error ?? `HTTP ${res.status}`);
      addLog(`${action.label}:已处理 ${j.affected ?? 0} 条`, true);
      void mutate();
    } catch (e) {
      addLog(`${action.label} 失败:${e instanceof Error ? e.message : "未知错误"}`, false);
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
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>STUDIO · 数据维护</span>
          </div>
          <h1 className="page-title at-h2" style={{ fontFamily: "var(--font-display)", marginTop: 4 }}>数据清理与维护</h1>
          <p className="page-sub" style={{ color: "var(--ink-3)", fontFamily: "var(--font-mono)", fontSize: 11.5 }}>手动清理过期数据 · 带"彻底删除"标记的操作不可恢复,请慎用</p>
        </div>
        <div className="flex gap8" style={{ alignItems: "center" }}>
          <span style={{ fontSize: 12, color: "var(--ink-3)", fontFamily: "var(--font-mono)" }}>清理多少天前的数据</span>
          <input
            className="at-input"
            type="number" value={days}
            onChange={(e) => setDays(Math.max(1, Math.min(365, parseInt(e.target.value) || 30)))}
            style={{ width: 88, textAlign: "center", padding: "7px 14px" }}
          />
        </div>
      </div>

      <div style={{ display: "grid", gap: 10 }}>
        {ACTIONS.map((a) => {
          const cand = data?.candidates[a.candidateField] ?? 0;
          return (
            <div
              key={a.key}
              className="at-card"
              style={{
                padding: "16px 20px",
                display: "flex", alignItems: "center", gap: 16,
                borderLeft: a.danger ? "3px solid var(--terra)" : "3px solid var(--sage)",
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: "var(--font-display)", fontSize: 17, fontWeight: 400, color: a.danger ? "var(--terra)" : "var(--ink)" }}>{a.label}</div>
                <div style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-3)", marginTop: 4, lineHeight: 1.5 }}>{a.desc}</div>
              </div>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: cand > 0 ? "var(--terra)" : "var(--ink-3)", textAlign: "right", flexShrink: 0 }}>
                {cand > 0 ? (
                  <span style={{ background: "var(--terra-soft)", borderRadius: 999, padding: "4px 12px", border: "1px solid oklch(0.85 0.08 35)" }}>待处理 {cand} 条</span>
                ) : "无需处理"}
              </div>
              <button
                type="button"
                className={`btn at-btn ${a.danger ? "at-btn-solid danger" : "primary"}`}
                style={a.danger ? { background: "var(--terra)", borderColor: "var(--terra)", color: "oklch(1 0 0)" } : {}}
                disabled={running !== null || cand === 0}
                onClick={() => run(a)}
              >
                {running === a.key ? "处理中…" : (a.danger ? "立即彻底删除" : "立即清理")}
              </button>
            </div>
          );
        })}
      </div>

      {log.length > 0 && (
        <>
          <div className="at-eyebrow" style={{ marginTop: 24, marginBottom: 10 }}>
            <span className="at-eyebrow-rule" />
            <span>操作日志</span>
          </div>
          <div className="at-card" style={{ padding: "10px 16px" }}>
            {log.map((l, i) => (
              <div key={i} style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, padding: "5px 0", color: l.ok ? "var(--ink)" : "var(--terra)", borderTop: i > 0 ? "1px solid var(--line)" : "none" }}>
                <span style={{ color: "var(--ink-4)", marginRight: 12 }}>{l.t}</span>
                {l.msg}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
