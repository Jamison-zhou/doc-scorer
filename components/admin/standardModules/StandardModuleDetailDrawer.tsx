"use client";

import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";
import type { DrawerState } from "./standardModulesTypes";

// ========================================================== Detail drawer ===

export function DetailDrawer({
  drawer,
  onClose,
}: {
  drawer: DrawerState;
  onClose: () => void;
}) {
  const url =
    drawer.kind === "module"
      ? `/api/admin/standard-modules/${drawer.id}`
      : `/api/admin/pattern-candidates/${drawer.id}`;
  const { data, error, isLoading } = useSWR<{
    module?: { id: string; name: string; version?: string; content: string; promoted_at?: string };
    candidate?: { id: string; name: string; topic: string; content: string; reuse_count: number; source_files: unknown };
  }>(url, swrFetcher, { revalidateOnFocus: false });

  const detail = drawer.kind === "module" ? data?.module : data?.candidate;

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "oklch(0.20 0.012 70 / 0.40)",
        zIndex: 50,
        display: "flex",
        justifyContent: "flex-end",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(720px, 92vw)",
          background: "var(--panel)",
          borderLeft: "1px solid var(--line)",
          boxShadow: "var(--shadow-pop)",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "12px 16px",
            borderBottom: "1px solid var(--line)",
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>
              {detail?.name ?? (isLoading ? "加载中…" : "—")}
            </div>
            <div className="mono muted-2" style={{ fontSize: 10.5 }}>
              {drawer.kind === "module" ? "标准模块" : "候选模式"}
            </div>
          </div>
          <button type="button" className="at-btn" onClick={onClose} style={{ padding: "7px 16px", fontSize: 13 }}>关闭</button>
        </div>
        <div style={{ flex: 1, overflow: "auto", padding: 16 }}>
          {error && (
            <div className="banner danger">加载失败:{(error as Error).message}</div>
          )}
          {!detail && !error && (
            <div className="muted">加载中…</div>
          )}
          {detail && (
            <pre
              style={{
                margin: 0,
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                fontFamily: "var(--font-mono)",
                fontSize: 12.5,
                lineHeight: 1.55,
                color: "var(--ink)",
              }}
            >
              {detail.content}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
