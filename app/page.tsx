"use client";

import { useState, useRef, useCallback } from "react";
import Link from "next/link";
import ScoreCircle from "@/components/ScoreCircle";
import Suggestion from "@/components/Suggestion";
import RunLogPanel from "@/components/RunLogPanel";
// import OptimizePanel from "@/components/OptimizePanel"; // A3 redesign: removed
import type { FullResult, Issue, IssueType } from "@/lib/types";

/* ---------- Icons (Lucide style, single-stroke) ---------- */
const Ico = {
  Upload: (p: { size?: number }) => (
    <svg width={p.size ?? 18} height={p.size ?? 18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="M17 8l-5-5-5 5" />
      <path d="M12 3v12" />
    </svg>
  ),
  File: (p: { size?: number }) => (
    <svg width={p.size ?? 14} height={p.size ?? 14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
    </svg>
  ),
  X: (p: { size?: number }) => (
    <svg width={p.size ?? 14} height={p.size ?? 14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  ),
  Arrow: (p: { size?: number }) => (
    <svg width={p.size ?? 14} height={p.size ?? 14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12h14M13 5l7 7-7 7" />
    </svg>
  ),
  Alert: (p: { size?: number }) => (
    <svg width={p.size ?? 14} height={p.size ?? 14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  ),
};

/* ---------- DiagPanel: per-requirement diagnostic block ---------- */
function DiagPanel({
  label,
  labelEn,
  tone,
  items,
}: {
  label: string;
  labelEn: string;
  tone: "ink" | "warn" | "accent";
  items: Issue[];
}) {
  const labelClass =
    tone === "accent"
      ? "text-accent"
      : tone === "warn"
      ? "text-warn"
      : "text-ink-soft";
  const dotColor =
    tone === "accent"
      ? "oklch(0.50 0.16 45)"
      : tone === "warn"
      ? "oklch(0.62 0.13 75)"
      : "oklch(0.62 0.008 60)";
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[8rem_1fr] gap-x-6 gap-y-2">
      <div className={`pt-0.5 ${labelClass}`}>
        <div className="text-xs font-medium flex items-baseline gap-1.5 whitespace-nowrap">
          <span>{label}</span>
          <span className="text-ink-faint num font-normal">{items.length}</span>
        </div>
        <div className="text-[10px] tracking-wider text-ink-faint mt-0.5 hidden sm:block">
          {labelEn}
        </div>
      </div>
      <ul className="space-y-2 min-w-0">
        {items.map((it, i) => (
          <li key={i} className="text-sm text-ink leading-relaxed flex gap-2.5">
            <span
              className="shrink-0 inline-block w-1 h-1 rounded-full mt-[0.6em]"
              style={{ background: dotColor }}
              aria-hidden
            />
            <span className="min-w-0">
              {it.quote && (
                <span className="font-mono text-ink-soft mr-1.5">「{it.quote}」</span>
              )}
              <span>{it.problem}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Home() {
  const [mode, setMode] = useState<"file" | "text">("file");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<FullResult | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);
  // const [optimizeFocusSeq, setOptimizeFocusSeq] = useState<number | "all" | null>(null); // A3 redesign: removed
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"suggestions" | "extraction">("suggestions");
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = (f: File) => { setFile(f); setResult(null); setError(null); };
  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); setDragging(false);
    const f = e.dataTransfer.files[0]; if (f) handleFile(f);
  }, []);

  const onSubmit = async () => {
    setLoading(true); setError(null); setResult(null); setRunId(null);
    try {
      const fd = new FormData();
      if (mode === "file" && file) fd.append("file", file);
      else if (mode === "text" && text.trim()) fd.append("file", new Blob([text], { type: "text/plain" }), "input.txt");
      else { setError("请上传文件或粘贴文档内容。"); setLoading(false); return; }
      const res = await fetch("/api/score", { method: "POST", body: fd });
      const data = await res.json();
      // 无论成败都保存 runId，方便用户查看日志（即使错误也有日志）
      if (data.runId) setRunId(data.runId);
      if (!res.ok) throw new Error(data.error ?? "评分失败");
      setResult(data.result);
      setView("suggestions");
    } catch (e) { setError(e instanceof Error ? e.message : "未知错误"); }
    finally { setLoading(false); }
  };

  const reset = () => { setResult(null); setRunId(null); setFile(null); setText(""); setError(null); };
  const canSubmit = mode === "file" ? !!file : text.trim().length >= 50;

  /** 跳转到指定需求：切到抽取 Tab，等渲染后滚动到 #req-{seq} */
  const jumpToReq = useCallback((seq: number) => {
    setView("extraction");
    requestAnimationFrame(() => {
      const el = document.getElementById(`req-${seq}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);
  const ex = result?.extraction;
  const sc = result?.scoring;

  return (
    <main className="min-h-screen flex flex-col">
      {/* TOP BAR */}
      <header className="h-12 px-6 flex items-center justify-between border-b border-rule shrink-0">
        <div className="flex items-center gap-3">
          <div
            className="w-5 h-5 grid place-items-center text-[10px] font-semibold text-surface"
            style={{ background: "oklch(0.20 0.012 60)", borderRadius: 2 }}
            aria-hidden
          >
            ds
          </div>
          <h1 className="text-sm font-medium tracking-tight">doc-scorer</h1>
          <span className="text-xs text-ink-mute hidden sm:inline">售前文档评分 · 提交研发前的最后一道关</span>
        </div>
        <div className="flex items-center gap-5">
          {/* A3 redesign: 一键优化 button removed
          {result && result.scoring.issues.length > 0 && (
            <button
              type="button"
              onClick={() => setOptimizeFocusSeq("all")}
              className="text-xs font-medium text-surface bg-ink hover:bg-accent transition-colors duration-150 inline-flex items-center gap-1.5 h-7 px-3"
              title="根据修改建议一键改写需求"
            >
              <span aria-hidden>✦</span>
              一键优化
              <span className="num text-surface/70">({result.scoring.issues.length})</span>
            </button>
          )}
          */}
          {runId && (
            <button
              type="button"
              onClick={() => setShowLog(true)}
              className="text-xs text-ink-mute hover:text-accent transition-colors duration-150 inline-flex items-center gap-1.5"
              title="查看本次评分的全链路日志"
            >
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-accent" aria-hidden />
              诊断
            </button>
          )}
          <Link
            href="/logs"
            className="text-xs text-ink-mute hover:text-ink transition-colors duration-150 hidden sm:inline-flex items-center gap-1"
          >
            历史
          </Link>
          {result && (
            <button
              onClick={reset}
              className="text-xs text-ink-mute hover:text-ink transition-colors duration-150 inline-flex items-center gap-1.5"
            >
              <Ico.Arrow size={12} />
              评分新文档
            </button>
          )}
        </div>
      </header>

      {showLog && runId && (
        <RunLogPanel runId={runId} onClose={() => setShowLog(false)} />
      )}

      {/* A3 redesign: OptimizePanel removed
      {optimizeFocusSeq !== null && result && (
        <OptimizePanel
          extraction={result.extraction}
          requirements={result.extraction.requirements}
          issues={result.scoring.issues}
          originalScoring={result.scoring}
          originRunId={runId}
          focusSeq={optimizeFocusSeq === "all" ? undefined : optimizeFocusSeq}
          onClose={() => setOptimizeFocusSeq(null)}
        />
      )}
      */}

      {/* MAIN — single column when no result, two columns when result */}
      <div className="flex-1 flex">
        {/* INTAKE STATE */}
        {!result && (
          <section className="flex-1 mx-auto w-full max-w-2xl px-6 py-16 sm:py-24">
            <div className="space-y-2 mb-8">
              <h2 className="text-xl font-semibold tracking-tight">提交需求确认单</h2>
              <p className="text-sm text-ink-soft">
                AI 评分。4 维度。逐条改写建议。通常需 20 至 40 秒。
              </p>
            </div>

            {/* mode tabs */}
            <div className="flex gap-1 mb-6 border-b border-rule">
              {(["file", "text"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => { setMode(m); setError(null); }}
                  className={`relative px-3 py-2 text-sm transition-colors duration-150 ${
                    mode === m ? "text-ink" : "text-ink-mute hover:text-ink-soft"
                  }`}
                >
                  {m === "file" ? "上传文件" : "粘贴文本"}
                  {mode === m && (
                    <span className="absolute left-0 right-0 -bottom-px h-[1.5px] bg-ink" />
                  )}
                </button>
              ))}
            </div>

            {/* file mode */}
            {mode === "file" && (
              <div
                role="button"
                tabIndex={0}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                onClick={() => inputRef.current?.click()}
                className={`px-6 py-12 cursor-pointer transition-colors duration-150 ${
                  dragging ? "bg-surface-2 border-ink" : "bg-surface-2 border-rule-strong hover:border-ink"
                }`}
                style={{ border: "1px dashed", borderColor: dragging ? "oklch(0.20 0.012 60)" : "oklch(0.82 0.006 60)" }}
              >
                <input
                  ref={inputRef}
                  type="file"
                  className="hidden"
                  accept=".pdf,.docx,.txt,.md"
                  onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
                />
                {file ? (
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-ink-soft shrink-0"><Ico.File size={16} /></span>
                      <div className="min-w-0">
                        <div className="text-sm text-ink truncate">{file.name}</div>
                        <div className="text-xs text-ink-mute num mt-0.5">{(file.size / 1024).toFixed(0)} KB</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setFile(null); }}
                      className="text-ink-mute hover:text-ink transition-colors duration-150 shrink-0"
                      aria-label="移除文件"
                    >
                      <Ico.X size={16} />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-4 text-ink-soft">
                    <Ico.Upload size={20} />
                    <div>
                      <div className="text-sm text-ink">拖入文档，或点击选择</div>
                      <div className="text-xs text-ink-mute mt-1">支持 PDF · DOCX · TXT · MD</div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* text mode */}
            {mode === "text" && (
              <div className="relative">
                <textarea
                  value={text}
                  onChange={(e) => { setText(e.target.value); setError(null); }}
                  placeholder="将需求确认单原文粘贴在此（不少于 50 字符）。"
                  className="w-full h-56 bg-surface-2 border border-rule-strong px-4 py-3 text-sm text-ink placeholder-ink-faint resize-none focus:outline-none focus:border-ink transition-colors duration-150 leading-relaxed"
                />
                <div className="absolute bottom-2 right-3 text-xs text-ink-mute num">
                  {text.trim().length} / 50
                </div>
              </div>
            )}

            {/* submit row */}
            <div className="mt-8 flex items-center justify-end gap-3">
              <button
                onClick={onSubmit}
                disabled={!canSubmit || loading}
                className="inline-flex items-center gap-2 h-9 px-4 text-sm font-medium text-surface bg-ink hover:bg-accent disabled:bg-ink-mute disabled:cursor-not-allowed transition-colors duration-150"
              >
                {loading ? (
                  <>
                    <span className="inline-block w-3 h-3 border border-surface/30 border-t-surface rounded-full animate-spin" />
                    评分中
                  </>
                ) : (
                  <>
                    开始评分
                    <Ico.Arrow size={14} />
                  </>
                )}
              </button>
            </div>

            {/* error */}
            {error && (
              <div className="mt-6 flex items-start gap-3 px-4 py-3 bg-accent-tint border border-accent-tint">
                <span className="text-accent shrink-0 mt-0.5"><Ico.Alert size={16} /></span>
                <div className="flex-1">
                  <div className="text-xs uppercase tracking-wider text-accent mb-0.5">出错了</div>
                  <p className="text-sm text-ink">{error}</p>
                  {runId && (
                    <button
                      type="button"
                      onClick={() => setShowLog(true)}
                      className="text-xs text-ink-mute hover:text-accent transition-colors duration-150 mt-2"
                    >
                      查看运行日志 →
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* RESULT STATE — two-column */}
        {result && sc && ex && (
          <>
            {/* LEFT: detail (~64%) */}
            <section className="flex-1 min-w-0 px-6 sm:px-10 py-10 max-w-4xl">
              {/* mobile/tablet score strip (visible below lg) */}
              <div className="lg:hidden flex items-center justify-between gap-4 mb-8 pb-5 border-b border-rule">
                <div className="flex items-baseline gap-3">
                  <div>
                    <div className="text-xs text-ink-mute mb-0.5">总分</div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-semibold num">{sc.total_score}</span>
                      <span className="text-xs text-ink-mute">/ 100</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="inline-flex items-center justify-center w-7 h-7 text-sm font-semibold num"
                    style={{
                      background: sc.grade === "S" ? "oklch(0.95 0.04 145)" : sc.grade === "A" ? "oklch(0.94 0.01 60)" : sc.grade === "B" ? "oklch(0.96 0.05 75)" : "oklch(0.96 0.05 30)",
                      color:      sc.grade === "S" ? "oklch(0.45 0.12 145)" : sc.grade === "A" ? "oklch(0.40 0.04 60)" : sc.grade === "B" ? "oklch(0.55 0.13 75)" : "oklch(0.50 0.18 30)",
                      borderRadius: 3,
                    }}
                  >
                    {sc.grade}
                  </span>
                  <span className="text-sm text-ink">{sc.grade_label}</span>
                </div>
              </div>

              {/* document header */}
              <div className="mb-8 pb-6 border-b border-rule">
                <div className="flex items-center gap-2 text-xs text-ink-mute mb-2">
                  <Ico.File size={12} />
                  <span className="truncate">
                    {file?.name || (ex.project_name ? `${ex.project_name}.txt` : "input.txt")}
                  </span>
                </div>
                <h2 className="text-xl font-semibold tracking-tight">
                  {ex.project_name || "需求确认单"}
                </h2>
                {sc.verdict && (
                  <p className="text-sm text-ink-soft mt-3 leading-relaxed max-w-[65ch]">
                    {sc.verdict}
                  </p>
                )}
              </div>

              {/* view tabs */}
              <div className="flex gap-1 mb-6 border-b border-rule">
                {([
                  ["suggestions", `修改建议 (${sc.issues.length})`],
                  ["extraction", "需求抽取"],
                ] as const).map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => setView(k)}
                    className={`relative px-3 py-2 text-sm transition-colors duration-150 ${
                      view === k ? "text-ink" : "text-ink-mute hover:text-ink-soft"
                    }`}
                  >
                    {label}
                    {view === k && (
                      <span className="absolute left-0 right-0 -bottom-px h-[1.5px] bg-ink" />
                    )}
                  </button>
                ))}
              </div>

              {/* suggestions — sort by priority then seq */}
              {view === "suggestions" && (
                <div>
                  {sc.issues.length === 0 ? (
                    <div className="py-16 text-center text-sm text-ink-mute">
                      没有发现问题。这份文档已经写得很好了。
                    </div>
                  ) : (
                    <div className="border-t border-rule">
                      {[...sc.issues]
                        .sort((a, b) => {
                          const pri = { 高: 0, 中: 1, 低: 2 } as const;
                          if (pri[a.priority] !== pri[b.priority]) return pri[a.priority] - pri[b.priority];
                          return a.seq - b.seq;
                        })
                        .map((s, i) => (
                          <Suggestion key={i} data={s} index={i} onSeqClick={jumpToReq} />
                        ))}
                    </div>
                  )}
                </div>
              )}

              {/* extraction */}
              {view === "extraction" && (
                <div className="space-y-12">
                  {/* requirements with embedded issues — main content */}
                  <div>
                    <div className="flex items-baseline justify-between mb-4">
                      <h3 className="text-xs uppercase tracking-wider text-ink-mute">
                        需求清单 <span className="num">({ex.requirements?.length ?? 0})</span>
                      </h3>
                      {sc.issues.length > 0 && (
                        <span className="text-xs text-ink-mute">
                          含 <span className="num text-accent font-medium">{sc.issues.length}</span> 处问题
                        </span>
                      )}
                    </div>
                    <ol className="border-t border-rule">
                      {ex.requirements?.map((r) => {
                        const reqIssues = sc.issues.filter((it) => it.seq === r.seq);
                        const ambig = reqIssues.filter((it) => it.type === "ambiguity");
                        const miss = reqIssues.filter((it) => it.type === "missing_rule");
                        const qs = reqIssues.filter((it) => it.type === "dev_question");
                        const hasAny = reqIssues.length > 0;

                        return (
                          <li
                            key={r.seq}
                            id={`req-${r.seq}`}
                            className="grid grid-cols-[2.5rem_1fr] gap-x-5 py-6 border-b border-rule scroll-mt-16"
                          >
                            <div className="text-md num font-medium text-ink-mute pt-0.5">
                              {String(r.seq).padStart(2, "0")}
                            </div>
                            <div className="space-y-3 min-w-0">
                              {/* header */}
                              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
                                <h4 className="text-base font-medium text-ink flex-1 min-w-0">{r.name}</h4>
                                {Array.isArray(r.platforms) &&
                                  r.platforms.map((p) => (
                                    <span
                                      key={p}
                                      className="text-xs text-ink-mute border border-rule px-1.5 py-0.5 leading-tight"
                                    >
                                      {p}
                                    </span>
                                  ))}
                                {/* A3 redesign: 优化此需求 button removed
                                {reqIssues.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setOptimizeFocusSeq(r.seq)}
                                    className="text-xs text-ink-mute hover:text-accent transition-colors duration-150 inline-flex items-center gap-1 shrink-0"
                                    title={`针对此需求的 ${reqIssues.length} 条建议进行改写`}
                                  >
                                    <span aria-hidden>✦</span>
                                    优化此需求
                                  </button>
                                )}
                                */}
                              </div>
                              {r.description && (
                                <p className="text-sm text-ink-soft leading-relaxed">{r.description}</p>
                              )}
                              {r.reason && (
                                <p className="text-sm text-ink-mute leading-relaxed">
                                  <span className="text-ink-faint mr-1">背景</span>
                                  {r.reason}
                                </p>
                              )}

                              {/* per-requirement issues, grouped by type */}
                              {hasAny && (
                                <div className="mt-4 pt-4 border-t border-rule space-y-4">
                                  {miss.length > 0 && (
                                    <DiagPanel
                                      label="缺失规则"
                                      labelEn="missing rules"
                                      tone="warn"
                                      items={miss}
                                    />
                                  )}
                                  {ambig.length > 0 && (
                                    <DiagPanel
                                      label="歧义点"
                                      labelEn="ambiguities"
                                      tone="ink"
                                      items={ambig}
                                    />
                                  )}
                                  {qs.length > 0 && (
                                    <DiagPanel
                                      label="开发必问"
                                      labelEn="dev questions"
                                      tone="accent"
                                      items={qs}
                                    />
                                  )}
                                </div>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  </div>

                  {/* global issues (seq=0 / type=global) */}
                  {(() => {
                    const globalIssues = sc.issues.filter((it) => it.seq === 0 || it.type === "global");
                    if (globalIssues.length === 0) return null;
                    return (
                      <div>
                        <h3 className="text-xs uppercase tracking-wider text-ink-mute mb-4">
                          全局问题 <span className="num">({globalIssues.length})</span>
                        </h3>
                        <DiagPanel
                          label="全局"
                          labelEn="global"
                          tone="ink"
                          items={globalIssues}
                        />
                      </div>
                    );
                  })()}

                  {/* basic info — demoted to bottom, single compact row */}
                  <div className="pt-6 border-t border-rule">
                    <details className="group">
                      <summary className="text-xs uppercase tracking-wider text-ink-mute cursor-pointer hover:text-ink-soft transition-colors duration-150 list-none flex items-center gap-2">
                        <span className="inline-block transition-transform duration-150 group-open:rotate-90 text-ink-faint">
                          ▸
                        </span>
                        基础信息
                        <span className="text-ink-faint normal-case tracking-normal">
                          (项目名 · 交付日期 · 联系人)
                        </span>
                      </summary>
                      <div className="mt-4">
                        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-2.5">
                          {[
                            ["项目名称", ex.project_name],
                            ["交付日期", ex.delivery_date],
                            ["甲方负责人", ex.client_contact?.name],
                            ["联系方式", ex.client_contact?.contact_info],
                          ].map(([k, v]) => {
                            const missing = !v;
                            return (
                              <div key={k} className="flex items-baseline gap-3 pb-2 border-b border-rule">
                                <dt className="text-xs text-ink-mute w-20 shrink-0">{k}</dt>
                                <dd className={`text-sm flex-1 ${missing ? "text-ink-faint italic" : "text-ink-soft"}`}>
                                  {missing ? "未填" : v}
                                </dd>
                              </div>
                            );
                          })}
                        </dl>
                      </div>
                    </details>
                  </div>
                </div>
              )}
            </section>

            {/* RIGHT: persistent score panel (~36%) */}
            <aside className="hidden lg:block w-[22rem] xl:w-[24rem] shrink-0 border-l border-rule bg-surface-2">
              <div className="sticky top-0 px-8 py-10">
                <ScoreCircle
                  score={sc.total_score}
                  grade={sc.grade}
                  gradeLabel={sc.grade_label}
                  dimensions={sc.dimensions}
                />
              </div>
            </aside>
          </>
        )}
      </div>
    </main>
  );
}
