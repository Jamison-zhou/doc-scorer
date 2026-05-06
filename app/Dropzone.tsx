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

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const POLL_INTERVAL_MS = 2000;

type Phase =
  | { kind: "idle" }
  | { kind: "selected"; file: File }
  | { kind: "preflight"; file: File }
  | { kind: "large_change"; file: File; magnitude: ChangeMagnitude }
  | { kind: "uploading"; file: File }
  | { kind: "queued"; runId: string; filename: string }
  | { kind: "running"; runId: string; filename: string }
  | { kind: "failed"; runId: string; filename: string; errorMessage: string };

const STATUS_TEXT: Record<"queued" | "running", string> = {
  queued: "已排队,等待开始…",
  running: "正在跑 全文复核 + 数值校对,大约 30 秒…",
};

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

function mapApiError(json: { error?: string; message?: string; used?: number; limit?: number; maxBytes?: number }): string {
  switch (json.error) {
    case "QUOTA_EXCEEDED":
      return `今日检测配额已用完(${json.used ?? "?"} / ${json.limit ?? "?"}),次日 0 点重置`;
    case "FILE_TOO_LARGE":
      return `文件超过 ${json.maxBytes ? formatBytes(json.maxBytes) : "上限"}`;
    case "INVALID_FILE_TYPE":
      return "只支持 .docx 文件";
    case "MISSING_FILE":
      return "请先选择文件";
    case "UNAUTHORIZED":
      return "登录已过期,请重新登录";
    default:
      return json.message ?? "上传失败,请重试";
  }
}

interface DropzoneProps {
  /** 报告页"提交新版本"链路传入 — 上一稿 runId, 写到 form 里给后端关联 */
  prevRunId?: string;
  /** 配合 prevRunId 显示 banner — 上一稿文件名 */
  prevFilename?: string;
}

function DropzoneInner({ prevRunId, prevFilename }: DropzoneProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  // URL ?prev=<id> 兜底 (Server 端没传 prevRunId 时, client 自己读 query)
  const effectivePrev = prevRunId ?? searchParams?.get("prev") ?? undefined;

  const [phase, setPhase] = React.useState<Phase>({ kind: "idle" });
  const [dragActive, setDragActive] = React.useState(false);
  const [errorHint, setErrorHint] = React.useState<string | null>(null);

  function selectFile(file: File) {
    setErrorHint(null);
    if (!/\.docx$/i.test(file.name)) {
      setErrorHint("只支持 .docx 文件");
      return;
    }
    if (file.size > MAX_BYTES) {
      setErrorHint(`文件超过 ${formatBytes(MAX_BYTES)} 上限(当前 ${formatBytes(file.size)})`);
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
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 14,
          padding: "28px 0 8px",
          textAlign: "center",
        }}
      >
        <Spinner />
        <p style={{ fontSize: 14, fontWeight: 500, color: "var(--ink)", margin: 0 }}>
          正在对比版本差异…
        </p>
      </div>
    );
  }

  /* ---------- large_change Modal ---------- */
  if (phase.kind === "large_change") {
    const { file, magnitude } = phase;
    return (
      <div
        style={{
          padding: "20px 0 8px",
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="lc-title"
          style={{
            background: "var(--bg-card, oklch(1 0 0))",
            border: "1.5px solid oklch(0.82 0.06 55)",
            borderRadius: "var(--r-md)",
            padding: "20px 22px",
          }}
        >
          <p
            id="lc-title"
            style={{
              margin: "0 0 10px",
              fontSize: 15,
              fontWeight: 700,
              color: "var(--ink)",
            }}
          >
            检测到大幅修订
          </p>
          <p
            style={{
              margin: "0 0 6px",
              fontSize: 13,
              color: "var(--ink-2)",
              lineHeight: 1.6,
            }}
          >
            系统对比发现本次变更较大:
          </p>
          <ul
            style={{
              margin: "0 0 12px 16px",
              padding: 0,
              fontSize: 13,
              color: "var(--ink)",
              lineHeight: 1.7,
            }}
          >
            <li>{magnitude.reason}</li>
          </ul>
          <p
            style={{
              margin: "0 0 18px",
              fontSize: 13,
              color: "var(--ink-2)",
              lineHeight: 1.6,
            }}
          >
            如果是小修订建议走「修订验证」(只验证上版问题,约 10 秒),
            如果是大改写建议「重新评审」(完整审查,约 30~60 秒)。
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button
              className="at-btn btn ghost"
              type="button"
              onClick={reset}
            >
              取消
            </button>
            <button
              className="at-btn btn ghost"
              type="button"
              onClick={() => doUpload(file, false)}
            >
              修订验证(快)
            </button>
            <button
              className="at-btn at-btn-solid btn primary"
              type="button"
              onClick={() => doUpload(file, true)}
            >
              重新评审(完整)
              <span className="at-btn-arrow">→</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- progress (queued/running) ---------- */
  if (phase.kind === "queued" || phase.kind === "running") {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 14,
          padding: "28px 0 8px",
          textAlign: "center",
        }}
      >
        <Spinner />
        <div>
          <p
            style={{
              fontSize: 14,
              fontWeight: 500,
              color: "var(--ink)",
              margin: 0,
            }}
          >
            {STATUS_TEXT[phase.kind]}
          </p>
          <p
            className="mono"
            style={{
              fontSize: 11,
              color: "var(--ink-3)",
              marginTop: 6,
              fontVariantNumeric: "tabular-nums",
            }}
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
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 14,
          padding: "28px 0 8px",
          textAlign: "center",
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: "50%",
            background: "var(--terra-soft)",
            border: "1px solid oklch(0.85 0.08 35)",
            display: "grid",
            placeItems: "center",
            color: "var(--terra)",
            fontWeight: 700,
            fontSize: 18,
          }}
          aria-hidden
        >
          !
        </div>
        <div style={{ textAlign: "center" }}>
          <p style={{ fontSize: 14, fontWeight: 500, color: "var(--terra)", margin: 0 }}>
            检测失败
          </p>
          <p
            className="mono"
            style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 4 }}
          >
            {phase.filename}
          </p>
          <p style={{ fontSize: 12.5, color: "var(--ink-2)", marginTop: 10, maxWidth: 420 }}>
            {phase.errorMessage}
          </p>
        </div>
        <button className="at-btn" type="button" onClick={reset}>
          重新上传
        </button>
      </div>
    );
  }

  /* ---------- idle / selected / uploading ---------- */
  // At this point phase.kind can only be "idle" | "selected" | "uploading"
  const file = phase.kind === "selected" || phase.kind === "uploading" ? phase.file : null;
  const isUploading = phase.kind === "uploading";

  return (
    <div>
      {/* 修订版 banner — 仅 effectivePrev 存在时显示 */}
      {effectivePrev && (
        <div
          role="status"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 14px",
            marginBottom: 12,
            background: "var(--sage-soft)",
            border: "1px solid oklch(0.80 0.05 175)",
            borderRadius: "var(--r-md)",
            fontSize: 12.5,
            color: "var(--sage)",
            lineHeight: 1.5,
          }}
        >
          <span style={{ fontFamily: "var(--font-display)", fontStyle: "italic", fontSize: 16, flexShrink: 0 }}>✦</span>
          <span style={{ flex: 1 }}>
            <b style={{ fontWeight: 600 }}>修订版上传</b>
            {prevFilename && (
              <>
                {" · "}
                <span className="mono" style={{ color: "var(--ink-2)" }}>{prevFilename}</span>
              </>
            )}
            {" · "}系统将核对上版问题是否已修复
          </span>
        </div>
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
          gap: 12,
          minHeight: 96,
          padding: "20px 16px",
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
              <p style={{ fontSize: 14, fontWeight: 500, color: "var(--ink)", margin: 0 }}>
                拖入 .docx 文件,或点击选择
              </p>
              <p style={{ fontSize: 12, marginTop: 4, color: "var(--ink-3)" }}>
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

/* ---------- atoms ---------- */
function Spinner() {
  return (
    <div
      style={{
        width: 28,
        height: 28,
        border: "2px solid var(--line)",
        borderTopColor: "var(--terra)",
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
    <svg width={32} height={32} viewBox="0 0 24 24" fill="none" stroke="var(--terra)" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
      <path d="M9 14h6M9 17h4" />
    </svg>
  );
}
