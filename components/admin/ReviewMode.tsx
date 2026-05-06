"use client";

import * as React from "react";
import { swrFetcher } from "@/lib/platform/swrFetcher";
import { ModulePicker } from "./ModulePicker";

type Outcome = "standard" | "custom" | "failed";

interface QueueItem {
  id: string;
  title: string;
  client_name: string | null;
  requirement_theme: string | null;
  requirement_run: {
    high_count: number | null;
    mid_count: number | null;
    low_count: number | null;
    total_issues: number | null;
  } | null;
}

interface Props {
  onClose: (didSave: boolean) => void;
}

const OUTCOME_LABEL: Record<Outcome, string> = {
  standard: "已用标准模块",
  custom: "大量定制",
  failed: "失败 / 被否",
};

export function ReviewMode({ onClose }: Props) {
  const [queue, setQueue] = React.useState<QueueItem[]>([]);
  const [index, setIndex] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [outcome, setOutcome] = React.useState<Outcome | null>(null);
  const [moduleId, setModuleId] = React.useState<string | null>(null);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [savedCount, setSavedCount] = React.useState(0);

  // 加载队列
  React.useEffect(() => {
    swrFetcher<{ items: QueueItem[] }>("/api/admin/cases?outcome=draft&pageSize=50")
      .then((data) => {
        setQueue(data.items ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const current = queue[index] ?? null;
  const total = queue.length;

  // 重置当前条目的表单
  React.useEffect(() => {
    setOutcome(null);
    setModuleId(null);
    setNote("");
  }, [index]);

  // 键盘快捷键
  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // 如果焦点在 input/textarea 里，除 Enter 外不触发
      const tag = (e.target as HTMLElement).tagName;
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON" || tag === "SELECT";

      if (e.key === "Enter" && !inInput) { e.preventDefault(); handleSave(); }
      if ((e.key === " " || e.key === "ArrowRight") && !inInput) { e.preventDefault(); handleSkip(); }
      if (e.key === "ArrowLeft" && !inInput) { e.preventDefault(); handlePrev(); }
      if (e.key === "1" && !inInput) setOutcome("standard");
      if (e.key === "2" && !inInput) setOutcome("custom");
      if (e.key === "3" && !inInput) setOutcome("failed");
      if (e.key === "Escape") onClose(savedCount > 0);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, outcome, moduleId, note, savedCount, busy]);

  async function handleSave() {
    if (!current || !outcome || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/cases/${current.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outcome,
          outcome_note: note.trim() || undefined,
          standard_module_id: moduleId,
        }),
      });
      if (!res.ok) return;  // silent skip on error, don't advance
      const newCount = savedCount + 1;
      setSavedCount(newCount);
      goNext(newCount);
    } finally {
      setBusy(false);
    }
  }

  function handleSkip() { goNext(); }
  function handlePrev() { if (index > 0) setIndex((i) => i - 1); }
  function goNext(newCount?: number) {
    const count = newCount ?? savedCount;
    if (index >= total - 1) {
      onClose(count > 0 || outcome !== null);
    } else {
      setIndex((i) => i + 1);
    }
  }

  if (loading) {
    return (
      <Overlay>
        <div style={{ color: "var(--ink-3)", fontSize: 14 }}>加载中…</div>
      </Overlay>
    );
  }

  if (total === 0) {
    return (
      <Overlay>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 18, marginBottom: 12 }}>没有待复盘的案例</div>
          <button type="button" className="at-btn" onClick={() => onClose(false)}>关闭</button>
        </div>
      </Overlay>
    );
  }

  if (!current) {
    return (
      <Overlay>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 18, marginBottom: 8 }}>✓ 本批复盘完成</div>
          <div style={{ fontSize: 13, color: "var(--ink-3)", marginBottom: 16 }}>
            已复盘 {savedCount} 条
          </div>
          <button type="button" className="at-btn at-btn-solid" onClick={() => onClose(savedCount > 0)}>
            返回列表
          </button>
        </div>
      </Overlay>
    );
  }

  const run = current.requirement_run;

  return (
    <Overlay>
      <div
        style={{
          background: "var(--panel)",
          border: "1px solid var(--line)",
          borderRadius: "var(--r)",
          boxShadow: "var(--shadow-pop)",
          width: "min(640px, 90vw)",
          maxHeight: "85vh",
          overflowY: "auto",
          padding: 0,
        }}
      >
        {/* 头部进度 */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "14px 20px",
            borderBottom: "1px solid var(--line)",
            fontSize: 13,
          }}
        >
          <span className="mono" style={{ color: "var(--ink-3)" }}>
            第 {index + 1} 条 / 共 {total} 条待复盘
          </span>
          <button
            type="button"
            className="at-btn"
            onClick={() => onClose(savedCount > 0)}
            style={{ padding: "4px 10px", fontSize: 12 }}
          >
            ✕ 退出
          </button>
        </div>

        {/* 案例信息 */}
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--line)" }}>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 400, marginBottom: 6 }}>
            {current.title}
          </div>
          {current.requirement_theme && (
            <div className="mono" style={{ fontSize: 11, color: "var(--ink-3)", marginBottom: 8 }}>
              {current.requirement_theme}
            </div>
          )}
          {run && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {[
                { label: "高", n: run.high_count ?? 0, color: "var(--high)" },
                { label: "中", n: run.mid_count ?? 0, color: "var(--warn)" },
                { label: "低", n: run.low_count ?? 0, color: "var(--ink-3)" },
                { label: "共", n: run.total_issues ?? 0, color: "var(--ink-2)" },
              ].map(({ label, n, color }) => (
                <span
                  key={label}
                  style={{
                    display: "inline-flex",
                    gap: 4,
                    alignItems: "baseline",
                    padding: "3px 10px",
                    fontSize: 11,
                    borderRadius: "var(--r)",
                    background: "var(--panel-2)",
                  }}
                >
                  {label}
                  <b className="mono tnum" style={{ color, fontSize: 12 }}>{n}</b>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 复盘表单 */}
        <div style={{ padding: "16px 20px" }}>
          {/* Outcome */}
          <div className="field" style={{ marginBottom: 14 }}>
            <label style={{ fontSize: 12 }}>
              复盘结论 <span className="mono" style={{ opacity: .4, fontSize: 10 }}>1/2/3</span>
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              {(["standard", "custom", "failed"] as Outcome[]).map((o, i) => (
                <button
                  key={o}
                  type="button"
                  className={`at-btn ${outcome === o ? "at-btn-active" : ""}`}
                  onClick={() => setOutcome(o)}
                  disabled={busy}
                  style={{ flex: 1, padding: "8px 0", fontSize: 12.5 }}
                >
                  {i + 1}. {OUTCOME_LABEL[o]}
                </button>
              ))}
            </div>
          </div>

          {/* 标准模块 */}
          {outcome === "standard" && (
            <div className="field" style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 12 }}>用了哪个标准模块</label>
              <ModulePicker value={moduleId} onChange={setModuleId} disabled={busy} />
            </div>
          )}

          {/* 备注 */}
          <div className="field" style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 12 }}>备注（可选）</label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              disabled={busy}
              placeholder="复盘备注…"
              style={{
                width: "100%",
                padding: 8,
                border: "1px solid var(--line)",
                borderRadius: "var(--r)",
                background: "var(--panel)",
                fontSize: 12.5,
                fontFamily: "var(--font-sans)",
                color: "var(--ink)",
                outline: "none",
                resize: "vertical",
                boxSizing: "border-box",
              }}
            />
          </div>

          {/* 操作行 */}
          <div style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center" }}>
            <button
              type="button"
              className="at-btn"
              onClick={handlePrev}
              disabled={index === 0 || busy}
              style={{ padding: "8px 14px", fontSize: 12 }}
            >
              ← 上一条
            </button>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="at-btn"
                onClick={handleSkip}
                disabled={busy}
                style={{ padding: "8px 14px", fontSize: 12 }}
              >
                跳过 →
              </button>
              <a
                href={`/admin/cases/${current.id}`}
                target="_blank"
                rel="noreferrer"
                className="at-btn"
                style={{ padding: "8px 14px", fontSize: 12 }}
              >
                查看详情 ↗
              </a>
              <button
                type="button"
                className="at-btn at-btn-solid"
                onClick={handleSave}
                disabled={!outcome || busy}
                style={{ padding: "8px 20px", fontSize: 12 }}
              >
                {busy ? "保存中…" : "保存并继续 Enter"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Overlay>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "oklch(0.20 0.02 260 / 0.48)",
        display: "grid",
        placeItems: "center",
        zIndex: 200,
        padding: "40px 20px",
      }}
    >
      {children}
    </div>
  );
}
