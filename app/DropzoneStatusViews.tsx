"use client";

import type { ChangeMagnitude } from "@/lib/domain/changeDetector";
import { STATUS_TEXT } from "./dropzoneModel";

interface DropzoneLargeChangeDialogProps {
  file: File;
  magnitude: ChangeMagnitude;
  onCancel: () => void;
  onVerification: (file: File) => void;
  onFullReview: (file: File) => void;
}

export function DropzonePreflightView() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
        minHeight: 320,
        padding: "20px 0",
        textAlign: "center",
      }}
    >
      <DropzoneSpinner />
      <p style={{ fontSize: 14, fontWeight: 500, color: "var(--ink)", margin: 0 }}>
        正在对比版本差异…
      </p>
    </div>
  );
}

export function DropzoneLargeChangeDialog({
  file,
  magnitude,
  onCancel,
  onVerification,
  onFullReview,
}: DropzoneLargeChangeDialogProps) {
  return (
    <div style={{ padding: "20px 0 8px" }}>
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
            margin: "0 0 14px",
            fontSize: 13,
            color: "var(--ink-2)",
            lineHeight: 1.6,
          }}
        >
          系统判断本次修改幅度较大（{magnitude.reason}），建议「重新评审」获得完整评估。
          如果你认为只是小幅修订，也可以选择「修订验证」（仅核查上版问题是否修复）。
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="at-btn btn ghost" type="button" onClick={onCancel}>
            取消
          </button>
          <button className="at-btn btn ghost" type="button" onClick={() => onVerification(file)}>
            修订验证(快)
          </button>
          <button className="at-btn at-btn-solid btn primary" type="button" onClick={() => onFullReview(file)}>
            重新评审(完整)
            <span className="at-btn-arrow">→</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function DropzoneProgressView({ status, filename }: { status: "queued" | "running"; filename: string }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
        minHeight: 320,
        padding: "20px 0",
        textAlign: "center",
      }}
    >
      <DropzoneSpinner />
      <div>
        <p
          style={{
            fontSize: 14,
            fontWeight: 500,
            color: "var(--ink)",
            margin: 0,
          }}
        >
          {STATUS_TEXT[status]}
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
          {filename}
        </p>
      </div>
    </div>
  );
}

export function DropzoneFailedView({
  filename,
  errorMessage,
  onReset,
}: {
  filename: string;
  errorMessage: string;
  onReset: () => void;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
        minHeight: 320,
        padding: "20px 0",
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
        <p className="mono" style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 4 }}>
          {filename}
        </p>
        <p style={{ fontSize: 12.5, color: "var(--ink-2)", marginTop: 10, maxWidth: 420 }}>
          {errorMessage}
        </p>
      </div>
      <button className="at-btn" type="button" onClick={onReset}>
        重新上传
      </button>
    </div>
  );
}

export function DropzoneRevisionBanner({ prevFilename }: { prevFilename?: string }) {
  return (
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
  );
}

export function DropzoneSpinner() {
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

export function UploadIcon() {
  return (
    <svg width={56} height={56} viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 16V4" />
      <path d="m7 9 5-5 5 5" />
      <path d="M5 20h14" />
    </svg>
  );
}

export function DocIcon() {
  return (
    <svg width={32} height={32} viewBox="0 0 24 24" fill="none" stroke="var(--terra)" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
      <path d="M9 14h6M9 17h4" />
    </svg>
  );
}
