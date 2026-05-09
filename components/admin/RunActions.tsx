"use client";

/**
 * RunActions —— admin run detail 页的操作组
 *
 * - 查看原文(任何 run): 优先 /api/admin/runs/[id]/preview-pdf (Word COM 转 PDF, 99% 还原),
 *   失败降级到 /api/admin/runs/[id]/raw-docx (docx-preview 浏览器端渲染, 95% 还原)
 * - 转换需求清单(0 issue): POST /api/admin/conversions — 同步等 LLM, 完成后跳详情页
 * - diff: GET /api/runs/[id]/diff — 弹 modal 显示 added/removed/persisted summary
 * - 重跑: POST /api/runs/[id]/rerun — 拿 newRunId 跳到新 run 详情页
 */

import * as React from "react";
import { useRouter } from "next/navigation";

interface DiffResp {
  has_previous: boolean;
  previous?: { id: string; completed_at: string | null };
  diff?: {
    summary: {
      delta_total: number;
      delta_high: number;
      delta_mid: number;
      delta_low: number;
      added_count: number;
      removed_count: number;
      persisted_count: number;
    };
    added: Array<{ id: string; detector: string; severity: string; message: string }>;
    removed: Array<{ id: string; detector: string; severity: string; message: string }>;
  };
}

interface ConvertResp {
  ok?: boolean;
  id?: string;
  status?: string;
  error?: string;
  message?: string;
}

interface RunActionsProps {
  runId: string;
  /** 总问题数 — 0 才显示"转换需求清单"按钮; null/undefined 等同于不为 0 */
  totalIssues?: number | null;
  /** run 是否已完成 — false 时所有按钮隐藏 (running/queued/failed 不能用) */
  isCompleted?: boolean;
  /** 是否有 module:conversions 权限 — 控制"转换"按钮显隐 */
  canConvert?: boolean;
}

export function RunActions({ runId, totalIssues, isCompleted, canConvert }: RunActionsProps) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<"diff" | "rerun" | "convert" | null>(null);
  const [diffModal, setDiffModal] = React.useState<DiffResp | null>(null);
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  function viewOriginal(): void {
    setErr(null);
    setPreviewOpen(true);
  }

  async function convertToBreakdown(): Promise<void> {
    if (
      !confirm(
        "调用 AI 把本份文档转成 B 级需求清单?\n大约 60-120 秒, 会消耗 tokens。完成后跳到 [需求转换] 模块查看。",
      )
    )
      return;
    setBusy("convert");
    setErr(null);
    try {
      const res = await fetch(`/api/admin/conversions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId }),
      });
      const j = (await res.json()) as ConvertResp;
      if (!res.ok || !j.id) {
        throw new Error(j.message ?? j.error ?? `HTTP ${res.status}`);
      }
      router.push(`/admin/conversions/${j.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "转换失败");
      setBusy(null);
    }
  }

  async function fetchDiff(): Promise<void> {
    setBusy("diff");
    setErr(null);
    try {
      const res = await fetch(`/api/runs/${runId}/diff`);
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error ?? `HTTP ${res.status}`);
      }
      const j = (await res.json()) as DiffResp;
      setDiffModal(j);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "对比失败");
    } finally {
      setBusy(null);
    }
  }

  async function rerun(): Promise<void> {
    if (!confirm("用同一份文件重新跑一次检测?\n会创建新的检测记录,旧记录不动。")) return;
    setBusy("rerun");
    setErr(null);
    try {
      const res = await fetch(`/api/runs/${runId}/rerun`, { method: "POST" });
      const j = (await res.json()) as { ok?: boolean; newRunId?: string; message?: string };
      if (!res.ok || !j.newRunId) {
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      // 跳到新检测详情页
      router.push(`/admin/runlogs/${j.newRunId}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "重新检测失败");
      setBusy(null);
    }
  }

  const showConvert = isCompleted !== false && canConvert && (totalIssues ?? -1) === 0;

  return (
    <>
      {/* 任何 completed run 都可看原文 */}
      {isCompleted !== false && (
        <button
          className="btn at-btn"
          type="button"
          disabled={busy !== null}
          onClick={viewOriginal}
          title="在线查看 docx 原文 (Word COM 转 PDF, 99% 还原; 失败降级到 docx-preview 95% 还原)"
        >
          📄 查看原文
        </button>
      )}

      {/* 仅 0 issue 才显示转换按钮 */}
      {showConvert && (
        <button
          className="btn at-btn"
          type="button"
          disabled={busy !== null}
          onClick={convertToBreakdown}
          title="把本份文档转成 B 级需求清单 (调用 AI, 60-120 秒)"
        >
          {busy === "convert" ? "AI 生成中…" : "🪄 转换为需求清单"}
        </button>
      )}

      <button className="btn at-btn" type="button" disabled={busy !== null} onClick={fetchDiff}>
        {busy === "diff" ? "对比中…" : "对比上一次检测"}
      </button>
      <button className="btn primary at-btn at-btn-solid" type="button" disabled={busy !== null} onClick={rerun}>
        {busy === "rerun" ? "排队中…" : "重新检测"}
      </button>
      {err && (
        <span style={{ marginLeft: 8, fontSize: 12, color: "var(--terra)" }}>{err}</span>
      )}
      {diffModal && <DiffModal data={diffModal} onClose={() => setDiffModal(null)} />}
      {previewOpen && (
        <PreviewModal runId={runId} onClose={() => setPreviewOpen(false)} />
      )}
    </>
  );
}

/* ================== Preview (查看原文) Modal ================== */
/**
 * 优先策略:
 *   1. fetch /preview-pdf — Word COM 转 PDF, 99% 还原, iframe 嵌
 *   2. PDF 失败 (Linux 部署 / Word 没装 / Word 启动失败) → fallback /raw-docx + docx-preview 渲染, 95% 还原
 *   3. 都失败 → 错误提示
 *
 * 加载顺序异步 + 状态机, 用户全程只看到一个 modal, 内部加载文案告诉走的哪条路.
 */

type PreviewMode =
  | { kind: "loading" }
  | { kind: "pdf"; blobUrl: string; filename: string }
  | { kind: "docx"; buffer: ArrayBuffer; filename: string }
  | { kind: "error"; message: string };

function PreviewModal({
  runId,
  onClose,
}: {
  runId: string;
  onClose: () => void;
}) {
  const [mode, setMode] = React.useState<PreviewMode>({ kind: "loading" });
  const docxContainerRef = React.useRef<HTMLDivElement | null>(null);
  const blobUrlRef = React.useRef<string | null>(null);

  // ESC 关闭
  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  // 加载流程: PDF 优先, 失败降级 docx-preview
  React.useEffect(() => {
    let cancelled = false;

    function readFilenameFromHeaders(res: Response, fallback: string): string {
      const disp = res.headers.get("content-disposition") ?? "";
      const m = disp.match(/filename\*=UTF-8''([^;]+)/i);
      return m ? decodeURIComponent(m[1]) : fallback;
    }

    (async () => {
      // === Try PDF first ===
      try {
        const res = await fetch(`/api/admin/runs/${runId}/preview-pdf`);
        if (!res.ok) {
          let msg = `HTTP ${res.status}`;
          try {
            const j = (await res.json()) as { error?: string; message?: string };
            msg = j.message ?? j.error ?? msg;
          } catch {
            /* ignore */
          }
          throw new Error(msg);
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        blobUrlRef.current = url;
        const filename = readFilenameFromHeaders(res, "preview.pdf");
        if (!cancelled) setMode({ kind: "pdf", blobUrl: url, filename });
        return;
      } catch (pdfErr) {
        // eslint-disable-next-line no-console
        console.warn("[preview] PDF 转换失败, 降级 docx-preview:", pdfErr);
      }

      // === Fallback to docx-preview ===
      try {
        const res = await fetch(`/api/admin/runs/${runId}/raw-docx`);
        if (!res.ok) {
          let msg = `HTTP ${res.status}`;
          try {
            const j = (await res.json()) as { error?: string; message?: string };
            msg = j.message ?? j.error ?? msg;
          } catch {
            /* ignore */
          }
          throw new Error(msg);
        }
        const buffer = await res.arrayBuffer();
        const filename = readFilenameFromHeaders(res, "preview.docx");
        if (!cancelled) setMode({ kind: "docx", buffer, filename });
      } catch (docxErr) {
        if (!cancelled) {
          setMode({
            kind: "error",
            message: docxErr instanceof Error ? docxErr.message : String(docxErr),
          });
        }
      }
    })();

    return () => {
      cancelled = true;
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, [runId]);

  // docx-preview 模式: 进入 docx 状态后 render
  React.useEffect(() => {
    if (mode.kind !== "docx") return;
    let cancelled = false;
    (async () => {
      try {
        const dp = await import("docx-preview");
        if (cancelled || !docxContainerRef.current) return;
        docxContainerRef.current.innerHTML = "";
        await dp.renderAsync(mode.buffer, docxContainerRef.current, undefined, {
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          ignoreFonts: false,
          breakPages: true,
          experimental: false,
          useBase64URL: true,
          className: "docx",
        });
      } catch (e) {
        if (!cancelled) {
          setMode({
            kind: "error",
            message: `docx-preview 渲染失败: ${e instanceof Error ? e.message : String(e)}`,
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode]);

  const filename =
    mode.kind === "pdf" || mode.kind === "docx" ? mode.filename : "查看原文";
  const statusText =
    mode.kind === "loading"
      ? "正在加载 (Word 转 PDF 约 2-4 秒)…"
      : mode.kind === "pdf"
        ? "Word 视觉 · 99% 还原 (PDF)"
        : mode.kind === "docx"
          ? "网页渲染 · 95% 还原 (Word 转换不可用,自动降级)"
          : "加载失败";

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.55)",
        display: "grid",
        placeItems: "center",
        zIndex: 9000,
        padding: "32px 16px",
      }}
    >
      <div
        className="at-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(1080px, 100%)",
          height: "calc(100vh - 64px)",
          display: "flex",
          flexDirection: "column",
          background: "var(--paper)",
          padding: 0,
          overflow: "hidden",
        }}
      >
        <header
          style={{
            padding: "12px 18px",
            borderBottom: "1px solid var(--line)",
            background: "var(--panel-2)",
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600 }}>📄 查看原文</span>
          <span
            className="mono"
            style={{ fontSize: 11.5, color: "var(--ink-3)", flex: 1, minWidth: 0 }}
            title={filename}
          >
            {filename}
          </span>
          <span style={{ fontSize: 11, color: "var(--ink-3)" }}>{statusText}</span>
          <button
            type="button"
            onClick={onClose}
            className="btn at-btn"
            style={{ padding: "4px 10px", fontSize: 12 }}
          >
            关闭 ✕
          </button>
        </header>

        {/* body */}
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
          {mode.kind === "loading" && (
            <div
              style={{
                flex: 1,
                display: "grid",
                placeItems: "center",
                color: "var(--ink-3)",
                fontSize: 13,
              }}
            >
              正在打开文档…
            </div>
          )}

          {mode.kind === "pdf" && (
            <iframe
              src={mode.blobUrl}
              title="docx 预览"
              style={{ flex: 1, border: "none", width: "100%" }}
            />
          )}

          {mode.kind === "docx" && (
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                background: "#e9e9e9",
                padding: "20px 0",
              }}
            >
              <div ref={docxContainerRef} />
            </div>
          )}

          {mode.kind === "error" && (
            <div
              style={{
                flex: 1,
                display: "grid",
                placeItems: "center",
                color: "var(--terra)",
                fontSize: 13,
                padding: 40,
                textAlign: "center",
              }}
            >
              加载失败:{mode.message}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DiffModal({ data, onClose }: { data: DiffResp; onClose: () => void }) {
  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0,
        background: "oklch(0.20 0.02 260 / 0.32)",
        display: "grid", placeItems: "center",
        zIndex: 100, padding: "40px 20px",
      }}
    >
      <div className="modal at-card" onClick={(e) => e.stopPropagation()} style={{ width: 560 }}>
        <div className="modal-head">
          <h3>跟上一次完成的检测对比</h3>
          <button className="x" type="button" onClick={onClose}>
            <svg className="icn" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
              <path d="M6 6l12 12M6 18 18 6" />
            </svg>
          </button>
        </div>
        <div className="modal-body">
          {!data.has_previous ? (
            <div className="banner info">
              这是同一文件的**首次**已完成检测,没有上一次可对比。
            </div>
          ) : (
            <>
              <div className="muted-2" style={{ fontSize: 11.5, marginBottom: 12 }}>
                对比基准:检测记录 <span className="mono">{data.previous!.id.slice(0, 12)}</span> ·
                完成时间 <span className="mono">{data.previous!.completed_at?.slice(0, 16) ?? "—"}</span>
              </div>

              <div className="metrics-row" style={{ marginBottom: 16 }}>
                <DeltaMetric label="总数变化" delta={data.diff!.summary.delta_total} />
                <DeltaMetric label="高变化" delta={data.diff!.summary.delta_high} highSev />
                <DeltaMetric label="中变化" delta={data.diff!.summary.delta_mid} />
                <DeltaMetric label="低变化" delta={data.diff!.summary.delta_low} />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 14 }}>
                <DiffStat label="新增" count={data.diff!.summary.added_count} color="var(--high)" />
                <DiffStat label="消失" count={data.diff!.summary.removed_count} color="var(--ok)" />
                <DiffStat label="未改" count={data.diff!.summary.persisted_count} color="var(--ink-3)" />
              </div>

              {data.diff!.added.length > 0 && (
                <details open style={{ marginBottom: 10 }}>
                  <summary style={{ fontSize: 12, fontWeight: 600, color: "var(--high)", cursor: "pointer" }}>
                    新增 {data.diff!.added.length} 条(改写后引入了新问题)
                  </summary>
                  <DiffList items={data.diff!.added} />
                </details>
              )}

              {data.diff!.removed.length > 0 && (
                <details open style={{ marginBottom: 10 }}>
                  <summary style={{ fontSize: 12, fontWeight: 600, color: "var(--ok)", cursor: "pointer" }}>
                    消失 {data.diff!.removed.length} 条(改写有效)
                  </summary>
                  <DiffList items={data.diff!.removed} />
                </details>
              )}

              {data.diff!.summary.persisted_count > 0 && (
                <p className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>
                  💡 仍有 {data.diff!.summary.persisted_count} 条问题没解决(上次有,这次还有)。
                </p>
              )}
            </>
          )}
        </div>
        <div className="modal-foot">
          <span className="spacer" />
          <button className="btn primary at-btn at-btn-solid" type="button" onClick={onClose}>知道了</button>
        </div>
      </div>
    </div>
  );
}

function DeltaMetric({ label, delta, highSev }: { label: string; delta: number; highSev?: boolean }) {
  const sign = delta > 0 ? "+" : delta < 0 ? "" : "";
  const color = delta > 0
    ? (highSev ? "var(--high)" : "var(--warn)")
    : delta < 0
      ? "var(--ok)"
      : "var(--ink-3)";
  return (
    <div className="metric">
      <div className="lbl">{label}</div>
      <div className="v" style={{ color }}>{sign}{delta}</div>
    </div>
  );
}

function DiffStat({ label, count, color }: { label: string; count: number; color: string }) {
  return (
    <div className="panel" style={{ padding: "8px 12px", textAlign: "center" }}>
      <div style={{ fontSize: 11, color: "var(--ink-3)" }}>{label}</div>
      <div className="mono tnum" style={{ fontSize: 18, fontWeight: 600, color, marginTop: 2 }}>{count}</div>
    </div>
  );
}

function DiffList({ items }: { items: Array<{ id: string; detector: string; severity: string; message: string }> }) {
  return (
    <ul style={{ margin: "6px 0 0 0", padding: 0, listStyle: "none", maxHeight: 160, overflowY: "auto" }}>
      {items.slice(0, 30).map((i) => (
        <li
          key={i.id}
          style={{
            padding: "6px 10px",
            borderBottom: "1px solid var(--line-soft, var(--line))",
            fontSize: 11.5,
          }}
        >
          <span className="mono" style={{ fontSize: 10, color: "var(--ink-3)", marginRight: 6 }}>
            [{i.severity.toUpperCase()}] {i.detector.split("_")[0]}
          </span>
          <span style={{ color: "var(--ink-2)" }}>{i.message.slice(0, 90)}{i.message.length > 90 ? "…" : ""}</span>
        </li>
      ))}
      {items.length > 30 && (
        <li style={{ padding: "6px 10px", fontSize: 11, color: "var(--ink-3)" }}>
          … 还有 {items.length - 30} 条
        </li>
      )}
    </ul>
  );
}
