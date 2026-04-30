"use client";

import { useEffect, useState } from "react";

export interface RunLogData {
  id: string;
  timestamp: string;
  durationMs: number;
  file: { name: string; size: number; mime: string };
  doc: { length: number; clipped: boolean; clippedLength: number };
  ai: {
    model: string;
    contextWindow: number;
    temperature: number;
    maxTokens: number;
    finishReason: string | null;
    usage: unknown;
    durationMs: number;
  };
  prompts: { systemHash: string; system: string; user: string };
  rawResponse: string;
  parseStrategy: "direct" | "salvaged" | "failed";
  result: unknown;
  error: string | null;
}

function bytesHuman(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

function Section({
  title,
  meta,
  defaultOpen = false,
  children,
}: {
  title: string;
  meta?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-rule">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between py-3 text-left hover:bg-surface-2 transition-colors duration-150 px-1"
      >
        <span className="flex items-center gap-2">
          <span
            className="text-ink-faint inline-block transition-transform duration-150"
            style={{ transform: open ? "rotate(90deg)" : "rotate(0)" }}
          >
            ▸
          </span>
          <span className="text-sm font-medium text-ink">{title}</span>
          {meta && <span className="text-xs text-ink-mute font-mono">{meta}</span>}
        </span>
      </button>
      {open && <div className="px-1 pb-4">{children}</div>}
    </section>
  );
}

function Pre({ children, maxHeight = 400 }: { children: string; maxHeight?: number }) {
  return (
    <pre
      className="text-xs font-mono bg-surface-2 border border-rule p-3 overflow-auto leading-relaxed text-ink-soft whitespace-pre-wrap break-all"
      style={{ maxHeight }}
    >
      {children}
    </pre>
  );
}

function KV({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-3 py-1.5 border-b border-rule last:border-b-0">
      <span className="text-xs text-ink-mute w-32 shrink-0">{k}</span>
      <span className="text-sm text-ink-soft min-w-0 break-all">{v}</span>
    </div>
  );
}

/* ---------- 内部内容（不含覆盖层），可被弹出层和单页共用 ---------- */
export function RunLogContent({ log }: { log: RunLogData }) {
  return (
    <>
      {/* overview always visible */}
      <div className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6">
        <KV k="时间" v={<span className="font-mono">{new Date(log.timestamp).toLocaleString()}</span>} />
        <KV k="耗时" v={<span className="num">{(log.durationMs / 1000).toFixed(2)} 秒</span>} />
        <KV
          k="文件"
          v={
            <>
              <span>{log.file.name}</span>{" "}
              <span className="text-ink-mute">· {bytesHuman(log.file.size)}</span>
            </>
          }
        />
        <KV k="文档字符数" v={<span className="num">{log.doc.length.toLocaleString()}</span>} />
        <KV
          k="送给 AI"
          v={
            log.doc.clipped ? (
              <span className="text-warn">
                裁剪到 <span className="num">{log.doc.clippedLength.toLocaleString()}</span> 字符（原文超长）
              </span>
            ) : (
              <span className="num">{log.doc.clippedLength.toLocaleString()} 字符（完整）</span>
            )
          }
        />
        <KV k="模型" v={<span className="font-mono">{log.ai.model}</span>} />
        <KV
          k="温度 / max_tokens"
          v={
            <span className="num font-mono">
              {log.ai.temperature} / {log.ai.maxTokens.toLocaleString()}
            </span>
          }
        />
        <KV
          k="finish_reason"
          v={
            <span
              className={
                log.ai.finishReason === "stop"
                  ? "text-ok"
                  : log.ai.finishReason === "length"
                  ? "text-warn"
                  : "text-ink"
              }
            >
              {log.ai.finishReason ?? "—"}
            </span>
          }
        />
        <KV
          k="JSON 解析"
          v={
            <span
              className={
                log.parseStrategy === "direct"
                  ? "text-ok"
                  : log.parseStrategy === "salvaged"
                  ? "text-warn"
                  : "text-accent"
              }
            >
              {log.parseStrategy === "direct"
                ? "直接解析成功"
                : log.parseStrategy === "salvaged"
                ? "救援后成功（输出有截断）"
                : "失败"}
            </span>
          }
        />
        <KV k="prompt 哈希" v={<span className="font-mono">{log.prompts.systemHash}</span>} />
        {!!(log.ai.usage as { total_tokens?: number })?.total_tokens && (
          <KV
            k="token 用量"
            v={
              <span className="font-mono num">
                prompt {(log.ai.usage as { prompt_tokens: number }).prompt_tokens} · completion{" "}
                {(log.ai.usage as { completion_tokens: number }).completion_tokens} · total{" "}
                {(log.ai.usage as { total_tokens: number }).total_tokens}
              </span>
            }
          />
        )}
        {log.error && (
          <div className="col-span-2 mt-2 px-3 py-2 border-l-2 border-accent bg-accent-tint">
            <div className="text-xs uppercase tracking-wider text-accent mb-0.5">错误</div>
            <div className="text-sm text-ink">{log.error}</div>
          </div>
        )}
      </div>

      {/* expandable sections */}
      <Section
        title="AI 原始输出"
        meta={`${log.rawResponse.length.toLocaleString()} 字符`}
        defaultOpen={true}
      >
        <Pre maxHeight={600}>{log.rawResponse || "(空)"}</Pre>
      </Section>

      <Section
        title="送给 AI 的 user message"
        meta={`${log.prompts.user.length.toLocaleString()} 字符`}
      >
        <Pre maxHeight={500}>{log.prompts.user}</Pre>
      </Section>

      <Section
        title="送给 AI 的 system prompt"
        meta={`${log.prompts.system.length.toLocaleString()} 字符 · hash ${log.prompts.systemHash}`}
      >
        <Pre maxHeight={500}>{log.prompts.system}</Pre>
      </Section>

      <Section title="返回前端的 result（解析后）" meta={log.result ? "见下" : "无"}>
        <Pre maxHeight={500}>
          {log.result ? JSON.stringify(log.result, null, 2) : "(无 result)"}
        </Pre>
      </Section>

      <p className="text-xs text-ink-faint py-6">
        日志保存在 <span className="font-mono">logs/runs/{log.id}.json</span>
        。包含完整的文档内容与 AI 输出，对外分享前注意脱敏。
      </p>
    </>
  );
}

/* ---------- 弹出层包装：评分结果页用 ---------- */
export default function RunLogPanel({
  runId,
  onClose,
}: {
  runId: string;
  onClose: () => void;
}) {
  const [log, setLog] = useState<RunLogData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    setError(null);
    fetch(`/api/logs/${encodeURIComponent(runId)}`)
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (cancel) return;
        if (!ok) setError(j.error ?? "加载失败");
        else setLog(j);
      })
      .catch((e) => !cancel && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => !cancel && setLoading(false));
    return () => {
      cancel = true;
    };
  }, [runId]);

  // ESC to close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/30 flex items-stretch justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-surface border-l border-rule overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-surface border-b border-rule px-6 py-4 flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-wider text-ink-mute">运行日志</div>
            <div className="text-sm font-mono text-ink mt-0.5">{runId}</div>
          </div>
          <div className="flex items-center gap-3">
            {log && (
              <a
                href={`/api/logs/${encodeURIComponent(runId)}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-ink-mute hover:text-accent transition-colors duration-150"
              >
                下载 JSON ↗
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="text-ink-mute hover:text-ink text-xl leading-none w-6 h-6 flex items-center justify-center"
              aria-label="关闭"
            >
              ×
            </button>
          </div>
        </div>

        <div className="px-6 py-2">
          {loading && <p className="text-sm text-ink-mute py-8">加载中…</p>}
          {error && (
            <div className="my-4 px-4 py-3 border-l-2 border-accent bg-accent-tint text-sm text-ink">
              {error}
            </div>
          )}
          {log && <RunLogContent log={log} />}
        </div>
      </div>
    </div>
  );
}
