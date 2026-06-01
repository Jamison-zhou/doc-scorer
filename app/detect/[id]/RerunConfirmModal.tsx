"use client";

import * as React from "react";

export function RerunConfirmModal({
  pending,
  onConfirm,
  onCancel,
}: {
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancelBtnRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    cancelBtnRef.current?.focus();
  }, []);

  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onCancel();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onCancel]);

  return (
    <div
      onClick={onCancel}
      style={{
        position: "fixed",
        inset: 0,
        background: "oklch(0 0 0 / 0.4)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        padding: "24px",
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rerun-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="panel"
        style={{
          width: "100%",
          maxWidth: 480,
          padding: "28px",
          borderRadius: "var(--r)",
          background: "var(--surface, #fff)",
          boxShadow: "0 8px 40px oklch(0 0 0 / 0.18)",
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <h2
          id="rerun-modal-title"
          style={{
            margin: 0,
            fontFamily: "var(--font-display)",
            fontStyle: "italic",
            fontSize: 22,
            fontWeight: 600,
            color: "var(--ink)",
            lineHeight: 1.25,
          }}
        >
          确认重新评审本版？
        </h2>

        <p
          style={{
            margin: 0,
            fontSize: 13.5,
            color: "var(--ink-3)",
            lineHeight: 1.7,
          }}
        >
          系统将忽略验证模式，对当前文档跑一次完整审查。
          <br />
          如果你做了较大改写，这能帮你发现验证模式漏掉的新问题。
          <br />
          新报告会作为后续修订版的新评分基线。
        </p>

        <div
          style={{
            padding: "10px 14px",
            borderRadius: "var(--r)",
            background: "oklch(0.97 0.06 80 / 0.85)",
            border: "1px solid oklch(0.80 0.12 80)",
            fontSize: 13,
            color: "oklch(0.38 0.10 75)",
            display: "flex",
            alignItems: "flex-start",
            gap: 8,
          }}
        >
          <span style={{ flexShrink: 0 }}>⚠</span>
          <span>这会消耗一次完整 LLM 检测配额（约 30–60s）。</span>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 10,
            marginTop: 4,
          }}
        >
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="at-btn"
            style={{
              fontSize: 13,
              padding: "8px 18px",
              background: "none",
              border: "1px solid var(--line)",
              color: "var(--ink-2)",
              cursor: "pointer",
            }}
          >
            取消
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            aria-disabled={pending}
            className="at-btn-solid"
            style={{
              fontSize: 13,
              padding: "8px 20px",
              cursor: pending ? "not-allowed" : "pointer",
              opacity: pending ? 0.6 : 1,
            }}
          >
            {pending ? "提交中…" : "确认重新评审 →"}
          </button>
        </div>
      </div>
    </div>
  );
}
