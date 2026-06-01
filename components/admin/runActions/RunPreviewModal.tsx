"use client";

import * as React from "react";
import type { PreviewMode } from "./runActionsTypes";
import {
  getPreviewFilename,
  getPreviewStatusText,
  readFilenameFromContentDisposition,
} from "./runActionsModel";

export function PreviewModal({
  runId,
  onClose,
}: {
  runId: string;
  onClose: () => void;
}) {
  const [mode, setMode] = React.useState<PreviewMode>({ kind: "loading" });
  const docxContainerRef = React.useRef<HTMLDivElement | null>(null);
  const blobUrlRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  React.useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const response = await fetch(`/api/admin/runs/${runId}/preview-pdf`);
        if (!response.ok) {
          let message = `HTTP ${response.status}`;
          try {
            const body = (await response.json()) as { error?: string; message?: string };
            message = body.message ?? body.error ?? message;
          } catch {
            /* ignore */
          }
          throw new Error(message);
        }

        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        blobUrlRef.current = blobUrl;
        const filename = readFilenameFromContentDisposition(
          response.headers.get("content-disposition"),
          "preview.pdf",
        );
        if (!cancelled) setMode({ kind: "pdf", blobUrl, filename });
        return;
      } catch (error) {
        // eslint-disable-next-line no-console
        console.warn("[preview] PDF conversion failed; falling back to docx-preview", error);
      }

      try {
        const response = await fetch(`/api/admin/runs/${runId}/raw-docx`);
        if (!response.ok) {
          let message = `HTTP ${response.status}`;
          try {
            const body = (await response.json()) as { error?: string; message?: string };
            message = body.message ?? body.error ?? message;
          } catch {
            /* ignore */
          }
          throw new Error(message);
        }

        const buffer = await response.arrayBuffer();
        const filename = readFilenameFromContentDisposition(
          response.headers.get("content-disposition"),
          "preview.docx",
        );
        if (!cancelled) setMode({ kind: "docx", buffer, filename });
      } catch (error) {
        if (!cancelled) {
          setMode({
            kind: "error",
            message: error instanceof Error ? error.message : String(error),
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

  React.useEffect(() => {
    if (mode.kind !== "docx") return;
    let cancelled = false;

    (async () => {
      try {
        const docxPreview = await import("docx-preview");
        if (cancelled || !docxContainerRef.current) return;
        docxContainerRef.current.innerHTML = "";
        await docxPreview.renderAsync(mode.buffer, docxContainerRef.current, undefined, {
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          ignoreFonts: false,
          breakPages: true,
          experimental: false,
          useBase64URL: true,
          className: "docx",
        });
      } catch (error) {
        if (!cancelled) {
          setMode({
            kind: "error",
            message: `docx-preview 渲染失败: ${error instanceof Error ? error.message : String(error)}`,
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [mode]);

  const filename = getPreviewFilename(mode);
  const statusText = getPreviewStatusText(mode);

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
        onClick={(event) => event.stopPropagation()}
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
          <span style={{ fontSize: 13, fontWeight: 600 }}>查看原文</span>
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
            关闭
          </button>
        </header>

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
              正在打开文档...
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
              加载失败: {mode.message}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
