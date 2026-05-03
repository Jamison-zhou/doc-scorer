"use client";

/**
 * Dropzone —— 首页上传 + 进度(P4 W3 核心)
 *
 * 设计(brief Q2B):上半 prominent dropzone,但不抢全屏;下半留给历史列表。
 *
 * 流程:
 *  1. drag/drop 或 click 选择 .docx 文件
 *  2. 立刻校验(扩展名 + ≤ 10MB),拒绝 inline 提示
 *  3. POST /api/detect → 拿 runId,进入"已入队"状态(本页继续)
 *  4. 每 2s GET /api/detect/{id} 轮询状态变化:
 *     queued → "已入队,等待 worker..."
 *     running → "正在跑 8 个 detector,约 30 秒..."
 *     completed → 自动 router.push(/detect/{id})
 *     failed → 显示 error_message + 重试按钮
 *  5. 不实现取消(P3 没 cancel API,简化)
 *
 * 进度可视化:状态文字 + 旋转 spinner + 估算时间(无伪进度条 — PRODUCT.md 不演戏)
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button, Spinner, useToast } from "@/components/ui";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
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
  queued: "已入队,等待 worker...",
  running: "正在跑 8 个 detector,约 30 秒...",
};

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export function Dropzone() {
  const router = useRouter();
  const toast = useToast();
  const [phase, setPhase] = React.useState<Phase>({ kind: "idle" });
  const [dragActive, setDragActive] = React.useState(false);
  const [errorHint, setErrorHint] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  /* ---------------- File select & validate ---------------- */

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
    // reset 让同一文件可重选
    e.target.value = "";
  }

  function onDrop(e: React.DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragActive(false);
    const f = e.dataTransfer.files?.[0];
    if (f) selectFile(f);
  }

  /* ---------------- Upload ---------------- */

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
        // 业务错误(配额超 / 文件超 / mime)
        const msg = mapApiError(json);
        toast.show(msg, "error");
        setPhase({ kind: "selected", file });
        setErrorHint(msg);
        return;
      }
      // 201 → 进入轮询
      setPhase({ kind: "queued", runId: json.runId, filename: file.name });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "网络异常,请重试";
      toast.show(msg, "error");
      setPhase({ kind: "selected", file });
      setErrorHint(msg);
    }
  }

  function mapApiError(json: { error?: string; message?: string; used?: number; limit?: number; resetAt?: string; maxBytes?: number }): string {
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

  /* ---------------- Polling ---------------- */

  React.useEffect(() => {
    if (phase.kind !== "queued" && phase.kind !== "running") return;
    const runId = phase.runId;
    const filename = phase.filename;
    let stopped = false;

    async function tick() {
      try {
        const res = await fetch(`/api/detect/${runId}`, { cache: "no-store" });
        if (stopped) return;
        if (!res.ok) {
          // 短暂网络错误,继续轮询
          return;
        }
        const json = await res.json();
        if (json.status === "completed") {
          stopped = true;
          // 跳报告页(本页 unmount,轮询自然停)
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

    tick(); // 立即一次,不要等 2s
    const id = setInterval(tick, POLL_INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [phase, router]);

  /* ---------------- Reset ---------------- */

  function reset() {
    setPhase({ kind: "idle" });
    setErrorHint(null);
  }

  /* ---------------- Render ---------------- */

  // 进度态(queued/running):占据 dropzone 位置,隐藏拖拽区
  if (phase.kind === "queued" || phase.kind === "running") {
    return (
      <div className="border-2 border-dashed border-rule rounded-xl px-8 py-16 bg-surface-2 flex flex-col items-center gap-4 text-center">
        <Spinner size="lg" className="text-ink-soft" />
        <div>
          <p className="text-base font-medium text-ink tracking-tight">
            {STATUS_TEXT[phase.kind]}
          </p>
          <p className="text-xs text-ink-mute mt-1.5 font-mono" data-tabular>
            {phase.filename}
          </p>
        </div>
      </div>
    );
  }

  // 失败态
  if (phase.kind === "failed") {
    return (
      <div className="border-2 border-dashed border-bad/30 rounded-xl px-8 py-16 bg-bad/5 flex flex-col items-center gap-4 text-center">
        <div className="w-10 h-10 rounded-full bg-bad/15 flex items-center justify-center text-bad text-xl font-bold">!</div>
        <div>
          <p className="text-base font-medium text-bad tracking-tight">检测失败</p>
          <p className="text-xs text-ink-mute mt-1.5 font-mono">{phase.filename}</p>
          <p className="text-sm text-ink-soft mt-3 max-w-md">{phase.errorMessage}</p>
        </div>
        <Button variant="secondary" size="md" onClick={reset}>
          重新上传
        </Button>
      </div>
    );
  }

  // idle / selected / uploading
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
        className={[
          "block border-2 border-dashed rounded-xl px-8 py-16 text-center cursor-pointer",
          "transition-colors duration-150 ease-out-quart",
          dragActive
            ? "border-ink bg-surface-2"
            : file
              ? "border-ink/40 bg-surface-2"
              : "border-rule bg-surface hover:bg-surface-2 hover:border-rule-strong",
        ].join(" ")}
      >
        <input
          ref={inputRef}
          id="docx-input"
          type="file"
          accept={ACCEPT}
          onChange={onInputChange}
          className="sr-only"
          disabled={isUploading}
        />
        {file ? (
          <div className="flex flex-col items-center gap-3">
            <p className="text-sm font-medium text-ink truncate max-w-md">{file.name}</p>
            <p className="text-xs text-ink-mute font-mono" data-tabular>
              {formatBytes(file.size)}
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <p className="text-base font-medium text-ink tracking-tight">
              拖入 .docx 文件,或点击选择
            </p>
            <p className="text-xs text-ink-mute mt-1">≤ 10MB · 仅支持 .docx</p>
          </div>
        )}
      </label>

      {errorHint && (
        <p className="mt-3 text-xs text-bad font-medium" role="alert">
          {errorHint}
        </p>
      )}

      {file && (
        <div className="mt-4 flex gap-3 justify-center">
          <Button variant="ghost" size="md" onClick={reset} disabled={isUploading}>
            重新选择
          </Button>
          <Button variant="primary" size="md" onClick={startUpload} loading={isUploading}>
            {isUploading ? "上传中..." : "开始检测"}
          </Button>
        </div>
      )}
    </div>
  );
}
