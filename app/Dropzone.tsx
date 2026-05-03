"use client";

/**
 * Dropzone —— 首页上传 + 进度 (P4 Phase 4 重写)
 *
 * 流程不变:
 *  1. drag/drop 或 click 选 .docx,本地校验 (扩展名 + 10MB)
 *  2. POST /api/detect → 拿 runId,进 queued
 *  3. 每 2s GET /api/detect/{id} 轮询
 *  4. completed → router.push(/detect/{id});failed → 显示 + 重试
 *
 * 视觉:用 design.css token,大上传区 (280px 高)、暖 cream 底、
 * 教官调性 (不演戏:无伪进度条,只有 spinner + 状态文字)。
 */

import * as React from "react";
import { useRouter } from "next/navigation";

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const POLL_INTERVAL_MS = 2000;

type Phase =
  | { kind: "idle" }
  | { kind: "selected"; file: File }
  | { kind: "uploading"; file: File }
  | { kind: "queued"; runId: string; filename: string }
  | { kind: "running"; runId: string; filename: string }
  | { kind: "failed"; runId: string; filename: string; errorMessage: string };

const STATUS_TEXT: Record<"queued" | "running", string> = {
  queued: "已入队,等待 worker…",
  running: "正在跑 8 个 detector,约 30 秒…",
};

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

function mapApiError(json: { error?: string; message?: string; used?: number; limit?: number; maxBytes?: number }): string {
  switch (json.error) {
    case "QUOTA_EXCEEDED":
      return `今日配额已用完(${json.used ?? "?"} / ${json.limit ?? "?"}),次日重置`;
    case "FILE_TOO_LARGE":
      return `文件超过 ${json.maxBytes ? formatBytes(json.maxBytes) : "限制"}`;
    case "INVALID_FILE_TYPE":
      return "仅支持 .docx 文件";
    case "MISSING_FILE":
      return "未选择文件";
    case "UNAUTHORIZED":
      return "登录态已过期,请重新登录";
    default:
      return json.message ?? "上传失败,请重试";
  }
}

export function Dropzone() {
  const router = useRouter();
  const [phase, setPhase] = React.useState<Phase>({ kind: "idle" });
  const [dragActive, setDragActive] = React.useState(false);
  const [errorHint, setErrorHint] = React.useState<string | null>(null);

  function selectFile(file: File) {
    setErrorHint(null);
    if (!/\.docx$/i.test(file.name)) {
      setErrorHint("仅支持 .docx 文件");
      return;
    }
    if (file.size > MAX_BYTES) {
      setErrorHint(`文件超过 ${formatBytes(MAX_BYTES)} 限制(当前 ${formatBytes(file.size)})`);
      return;
    }
    setPhase({ kind: "selected", file });
  }

  function onInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) selectFile(f);
    e.target.value = "";
  }

  function onDrop(e: React.DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragActive(false);
    const f = e.dataTransfer.files?.[0];
    if (f) selectFile(f);
  }

  async function startUpload() {
    if (phase.kind !== "selected") return;
    const file = phase.file;
    setPhase({ kind: "uploading", file });
    setErrorHint(null);

    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await fetch("/api/detect", { method: "POST", body: formData });
      const json = await res.json();
      if (!res.ok) {
        const msg = mapApiError(json);
        setPhase({ kind: "selected", file });
        setErrorHint(msg);
        return;
      }
      setPhase({ kind: "queued", runId: json.runId, filename: file.name });
    } catch (err) {
      setPhase({ kind: "selected", file });
      setErrorHint(err instanceof Error ? err.message : "网络异常,请重试");
    }
  }

  React.useEffect(() => {
    if (phase.kind !== "queued" && phase.kind !== "running") return;
    const runId = phase.runId;
    const filename = phase.filename;
    let stopped = false;

    async function tick() {
      try {
        const res = await fetch(`/api/detect/${runId}`, { cache: "no-store" });
        if (stopped || !res.ok) return;
        const json = await res.json();
        if (json.status === "completed") {
          stopped = true;
          router.push(`/detect/${runId}`);
          return;
        }
        if (json.status === "failed") {
          stopped = true;
          setPhase({
            kind: "failed",
            runId,
            filename,
            errorMessage: json.error_message ?? json.message ?? "未知错误",
          });
          return;
        }
        if (json.status === "running" && phase.kind !== "running") {
          setPhase({ kind: "running", runId, filename });
        }
      } catch {
        // 网络抖动,下次再来
      }
    }

    tick();
    const id = setInterval(tick, POLL_INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [phase, router]);

  function reset() {
    setPhase({ kind: "idle" });
    setErrorHint(null);
  }

  /* ---------- progress (queued/running) ---------- */
  if (phase.kind === "queued" || phase.kind === "running") {
    return (
      <div className="panel" style={dropzoneShellStyle("progress")}>
        <Spinner />
        <div style={{ textAlign: "center" }}>
          <p style={{ fontSize: 14, fontWeight: 500, color: "var(--ink)", margin: 0 }}>
            {STATUS_TEXT[phase.kind]}
          </p>
          <p
            className="mono"
            style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 6, fontVariantNumeric: "tabular-nums" }}
          >
            {phase.filename}
          </p>
        </div>
      </div>
    );
  }

  /* ---------- failed ---------- */
  if (phase.kind === "failed") {
    return (
      <div
        className="panel"
        style={{
          ...dropzoneShellStyle("failed"),
          background: "oklch(0.97 0.04 30)",
          borderColor: "oklch(0.85 0.10 30)",
        }}
      >
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: "50%",
            background: "oklch(0.92 0.08 30)",
            display: "grid",
            placeItems: "center",
            color: "var(--danger)",
            fontWeight: 700,
            fontSize: 18,
          }}
          aria-hidden
        >
          !
        </div>
        <div style={{ textAlign: "center" }}>
          <p style={{ fontSize: 14, fontWeight: 500, color: "var(--danger)", margin: 0 }}>
            检测失败
          </p>
          <p
            className="mono"
            style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 4 }}
          >
            {phase.filename}
          </p>
          <p style={{ fontSize: 12.5, color: "var(--ink-2)", marginTop: 10, maxWidth: 480 }}>
            {phase.errorMessage}
          </p>
        </div>
        <button className="btn" type="button" onClick={reset}>
          重新上传
        </button>
      </div>
    );
  }

  /* ---------- idle / selected / uploading ---------- */
  const file = phase.kind === "selected" || phase.kind === "uploading" ? phase.file : null;
  const isUploading = phase.kind === "uploading";

  return (
    <div>
      <label
        htmlFor="docx-input"
        onDragEnter={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={() => setDragActive(false)}
        onDrop={onDrop}
        style={{
          ...dropzoneShellStyle("idle"),
          cursor: "pointer",
          borderStyle: "dashed",
          borderWidth: 2,
          borderColor: dragActive
            ? "var(--ink)"
            : file
              ? "var(--line-strong)"
              : "var(--line-2)",
          background: dragActive
            ? "var(--accent-soft)"
            : file
              ? "var(--panel-2)"
              : "var(--panel)",
          transition: "background .15s, border-color .15s",
        }}
      >
        <input
          id="docx-input"
          type="file"
          accept={ACCEPT}
          onChange={onInputChange}
          className="sr-only"
          disabled={isUploading}
        />
        {file ? (
          <>
            <DocIcon />
            <div style={{ textAlign: "center" }}>
              <p style={{ fontSize: 14, fontWeight: 500, color: "var(--ink)", margin: 0, maxWidth: 480 }}>
                {file.name}
              </p>
              <p className="mono" style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 4, fontVariantNumeric: "tabular-nums" }}>
                {formatBytes(file.size)}
              </p>
            </div>
          </>
        ) : (
          <>
            <UploadIcon />
            <div style={{ textAlign: "center" }}>
              <p style={{ fontSize: 14, fontWeight: 500, color: "var(--ink)", margin: 0 }}>
                拖入 .docx 文件,或点击选择
              </p>
              <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                ≤ 10 MB · 仅支持 .docx
              </p>
            </div>
          </>
        )}
      </label>

      {errorHint && (
        <p
          role="alert"
          style={{
            marginTop: 10,
            fontSize: 12,
            fontWeight: 500,
            color: "var(--danger)",
          }}
        >
          {errorHint}
        </p>
      )}

      {file && (
        <div style={{ marginTop: 14, display: "flex", gap: 8, justifyContent: "center" }}>
          <button className="btn ghost" type="button" onClick={reset} disabled={isUploading}>
            重新选择
          </button>
          <button
            className="btn primary"
            type="button"
            onClick={startUpload}
            disabled={isUploading}
          >
            {isUploading ? "上传中…" : "开始检测"}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------- atoms ---------- */
function dropzoneShellStyle(_kind: "idle" | "progress" | "failed"): React.CSSProperties {
  return {
    minHeight: 280,
    borderRadius: "var(--r-md)",
    padding: "44px 24px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    textAlign: "center",
  };
}

function Spinner() {
  return (
    <div
      style={{
        width: 28,
        height: 28,
        border: "2px solid var(--line)",
        borderTopColor: "var(--ink)",
        borderRadius: "50%",
        animation: "ds-spin 0.8s linear infinite",
      }}
      role="progressbar"
      aria-label="处理中"
    />
  );
}

function UploadIcon() {
  return (
    <svg width={32} height={32} viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 16V4" />
      <path d="m7 9 5-5 5 5" />
      <path d="M5 20h14" />
    </svg>
  );
}

function DocIcon() {
  return (
    <svg width={32} height={32} viewBox="0 0 24 24" fill="none" stroke="var(--ink-2)" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
      <path d="M9 14h6M9 17h4" />
    </svg>
  );
}
