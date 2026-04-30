"use client";

import { useState, useRef, useCallback } from "react";
import Link from "next/link";
import RunLogPanel from "@/components/RunLogPanel";
import ReviewWorkbench from "@/components/ReviewWorkbench";
import type { FullResult } from "@/lib/types";
import { makeReviewsWriter } from "@/lib/sessionStore";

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

export default function Home() {
  const [mode, setMode] = useState<"file" | "text">("file");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<FullResult | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = (f: File) => { setFile(f); setResult(null); setError(null); };
  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); setDragging(false);
    const f = e.dataTransfer.files[0]; if (f) handleFile(f);
  }, []);

  const onSubmit = async () => {
    // 清旧 runId 的合议存档（避免污染新评分）
    if (runId) {
      const w = makeReviewsWriter(() => runId);
      w.clear(runId);
    }
    setLoading(true); setError(null); setResult(null); setRunId(null);
    try {
      const fd = new FormData();
      if (mode === "file" && file) fd.append("file", file);
      else if (mode === "text" && text.trim()) fd.append("file", new Blob([text], { type: "text/plain" }), "input.txt");
      else { setError("请上传文件或粘贴文档内容。"); setLoading(false); return; }
      const res = await fetch("/api/score", { method: "POST", body: fd });
      const data = await res.json();
      if (data.runId) setRunId(data.runId);
      if (!res.ok) throw new Error(data.error ?? "评分失败");
      // 把 meta 合并进 result，让 ReviewWorkbench 能读到 truncated 等
      setResult({ ...(data.result as FullResult), meta: data.meta });
    } catch (e) { setError(e instanceof Error ? e.message : "未知错误"); }
    finally { setLoading(false); }
  };

  const reset = () => {
    if (runId) {
      const w = makeReviewsWriter(() => runId);
      w.clear(runId);
    }
    setResult(null); setRunId(null); setFile(null); setText(""); setError(null);
  };
  const canSubmit = mode === "file" ? !!file : text.trim().length >= 50;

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

        {/* RESULT STATE — 合议工作台 */}
        {result && (
          <ReviewWorkbench
            result={result}
            runId={runId}
            fileName={file?.name ?? "input.txt"}
            onReset={reset}
            onShowLog={() => setShowLog(true)}
          />
        )}
      </div>
    </main>
  );
}
