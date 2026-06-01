"use client";

/**
 * Dropzone —— 首页上传 + 进度 (Wave 2A Atelier 化)
 *
 * 流程不变:
 *  1. drag/drop 或 click 选 .docx,本地校验 (扩展名 + 10MB)
 *  2. POST /api/detect → 拿 runId,进 queued
 *  3. 每 2s GET /api/detect/{id} 轮询
 *  4. completed → router.push(/detect/{id});failed → 显示 + 重试
 *
 * 注:报告页 SSR 自动从 run.prev_run_id 兜底展开版本对比,
 *    所以这里跳转不再需要带 ?compareWith=… 参数。
 *
 * 视觉:Atelier .at-btn / .at-card token,嵌在首页上传卡片内。
 */

import * as React from "react";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { ChangeMagnitude } from "@/lib/domain/changeDetector";
import {
  DocIcon,
  DropzoneFailedView,
  DropzoneLargeChangeDialog,
  DropzonePreflightView,
  DropzoneProgressView,
  DropzoneRevisionBanner,
  UploadIcon,
} from "./DropzoneStatusViews";
import {
  ACCEPT,
  getActiveFile,
  formatBytes,
  isUploadingPhase,
  mapApiError,
  POLL_INTERVAL_MS,
  validateDocxFile,
  type DropzonePhase,
  type DropzoneProps,
} from "./dropzoneModel";

function DropzoneInner({ prevRunId, prevFilename }: DropzoneProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  // URL ?prev=<id> 兜底 (Server 端没传 prevRunId 时, client 自己读 query)
  const effectivePrev = prevRunId ?? searchParams?.get("prev") ?? undefined;

  const [phase, setPhase] = React.useState<DropzonePhase>({ kind: "idle" });
  const [dragActive, setDragActive] = React.useState(false);
  const [errorHint, setErrorHint] = React.useState<string | null>(null);

  function selectFile(file: File) {
    setErrorHint(null);
    const validationError = validateDocxFile(file);
    if (validationError) {
      setErrorHint(validationError);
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
    setErrorHint(null);

    // 修订版上传：先跑 preflight 检测大变更
    if (effectivePrev) {
      setPhase({ kind: "preflight", file });
      try {
        const pf = new FormData();
        pf.append("file", file);
        pf.append("prev_run_id", effectivePrev);
        const pfRes = await fetch("/api/detect/preflight", { method: "POST", body: pf });
        const pfJson = await pfRes.json() as {
          ok: boolean;
          changeMagnitude?: ChangeMagnitude;
          recommended?: string;
          error?: string;
        };
        if (pfRes.ok && pfJson.ok && pfJson.changeMagnitude?.isLarge) {
          // 大变更 → 弹 Modal 让用户选择
          setPhase({ kind: "large_change", file, magnitude: pfJson.changeMagnitude });
          return;
        }
        // preflight 失败 / 非大变更 → 直接走正常上传（验证模式）
      } catch {
        // preflight 网络异常忽略，降级走正常流程
      }
    }

    await doUpload(file, false);
  }

  /** 实际上传到 /api/detect */
  async function doUpload(file: File, forceFullReview: boolean) {
    setPhase({ kind: "uploading", file });
    setErrorHint(null);

    const formData = new FormData();
    formData.append("file", file);
    if (effectivePrev) formData.append("prev_run_id", effectivePrev);
    if (forceFullReview) formData.append("force_full_review", "true");
    try {
      const res = await fetch("/api/detect", { method: "POST", body: formData });
      const json = await res.json() as {
        runId?: string;
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        const msg = mapApiError(json);
        setPhase({ kind: "selected", file });
        setErrorHint(msg);
        return;
      }
      setPhase({ kind: "queued", runId: json.runId as string, filename: file.name });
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
          // 直接跳报告页;若是修订版,SSR 自动从 run.prev_run_id 兜底展开版本对比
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

  /* ---------- preflight (轻量预检中) ---------- */
  if (phase.kind === "preflight") {
    return <DropzonePreflightView />;
  }

  /* ---------- large_change Modal ---------- */
  if (phase.kind === "large_change") {
    const { file, magnitude } = phase;
    return (
      <DropzoneLargeChangeDialog
        file={file}
        magnitude={magnitude}
        onCancel={reset}
        onVerification={(targetFile) => void doUpload(targetFile, false)}
        onFullReview={(targetFile) => void doUpload(targetFile, true)}
      />
    );
  }

  /* ---------- progress (queued/running) ---------- */
  if (phase.kind === "queued" || phase.kind === "running") {
    return <DropzoneProgressView status={phase.kind} filename={phase.filename} />;
  }

  /* ---------- failed ---------- */
  if (phase.kind === "failed") {
    return (
      <DropzoneFailedView
        filename={phase.filename}
        errorMessage={phase.errorMessage}
        onReset={reset}
      />
    );
  }

  /* ---------- idle / selected / uploading ---------- */
  // At this point phase.kind can only be "idle" | "selected" | "uploading"
  const file = getActiveFile(phase);
  const isUploading = isUploadingPhase(phase);

  return (
    <div>
      {/* 修订版 banner — 仅 effectivePrev 存在时显示 */}
      {effectivePrev && (
        <DropzoneRevisionBanner prevFilename={prevFilename} />
      )}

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
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 18,
          minHeight: 320,
          padding: "40px 24px",
          borderRadius: "var(--r-md)",
          borderStyle: "dashed",
          borderWidth: 2,
          borderColor: dragActive
            ? "var(--terra)"
            : file
              ? "var(--line-strong)"
              : "var(--line-2)",
          background: dragActive
            ? "oklch(0.94 0.06 30 / 0.5)"
            : file
              ? "oklch(1 0 0 / 0.6)"
              : "oklch(1 0 0 / 0.35)",
          cursor: "pointer",
          transition: "background .15s, border-color .15s",
          textAlign: "center",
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
              <p style={{ fontSize: 14, fontWeight: 500, color: "var(--ink)", margin: 0, maxWidth: 420 }}>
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
              <p style={{ fontSize: 18, fontWeight: 600, color: "var(--ink)", margin: 0, letterSpacing: "0.01em" }}>
                拖入 .docx 文件,或点击选择
              </p>
              <p style={{ fontSize: 12.5, marginTop: 8, color: "var(--ink-3)" }}>
                ≤ 10 MB · 只支持 .docx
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
            color: "var(--terra)",
          }}
        >
          {errorHint}
        </p>
      )}

      {file && (
        <div style={{ marginTop: 14, display: "flex", gap: 8, justifyContent: "flex-start" }}>
          <button className="at-btn btn ghost" type="button" onClick={reset} disabled={isUploading}>
            重新选择
          </button>
          <button
            className="at-btn at-btn-solid btn primary"
            type="button"
            onClick={startUpload}
            disabled={isUploading}
          >
            {isUploading ? "上传中…" : "开始检测"}
            {!isUploading && <span className="at-btn-arrow">→</span>}
          </button>
        </div>
      )}
    </div>
  );
}

export function Dropzone(props: DropzoneProps = {}) {
  return (
    <Suspense
      fallback={
        <p className="mono" style={{ margin: 0, fontSize: 12, color: "var(--ink-3)" }}>
          加载上传…
        </p>
      }
    >
      <DropzoneInner {...props} />
    </Suspense>
  );
}
