"use client";

import * as React from "react";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";

interface Module {
  id: string;
  name: string;
  usage_count: number;
}

interface Props {
  value: string | null;
  onChange: (id: string | null) => void;
  disabled?: boolean;
}

export function ModulePicker({ value, onChange, disabled }: Props) {
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const { data } = useSWR<{ items: Module[] }>(
    "/api/admin/standard-modules?active=true",
    swrFetcher,
    { revalidateOnFocus: false },
  );

  const modules = data?.items ?? [];
  const filtered = search.trim()
    ? modules.filter((m) =>
        m.name.toLowerCase().includes(search.trim().toLowerCase()),
      )
    : modules;

  const selected = modules.find((m) => m.id === value) ?? null;

  // 点击外部关闭
  React.useEffect(() => {
    if (!open) return;
    function handle(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [open]);

  return (
    <div ref={containerRef} style={{ position: "relative" }}>
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <button
          type="button"
          className="at-input"
          disabled={disabled}
          onClick={() => setOpen((v) => !v)}
          style={{
            flex: 1,
            textAlign: "left",
            cursor: "pointer",
            color: selected ? "var(--ink)" : "var(--ink-4)",
            fontSize: 13,
          }}
        >
          {selected ? selected.name : "搜索并选择标准模块…"}
        </button>
        {value && (
          <button
            type="button"
            className="at-btn"
            disabled={disabled}
            onClick={() => { onChange(null); setSearch(""); }}
            style={{ padding: "6px 10px", fontSize: 12 }}
            title="清除"
          >
            ✕
          </button>
        )}
      </div>

      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            left: 0,
            right: 0,
            zIndex: 60,
            background: "var(--panel)",
            border: "1px solid var(--line)",
            borderRadius: "var(--r)",
            boxShadow: "var(--shadow-pop)",
            maxHeight: 240,
            overflowY: "auto",
          }}
        >
          <div style={{ padding: "6px 8px", borderBottom: "1px solid var(--line)" }}>
            <input
              className="at-input"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="输入模块名过滤…"
              style={{ width: "100%", fontSize: 12.5 }}
            />
          </div>
          {filtered.length === 0 ? (
            <div style={{ padding: "10px 14px", fontSize: 12, color: "var(--ink-3)" }}>
              无匹配模块
            </div>
          ) : (
            filtered.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => { onChange(m.id); setOpen(false); setSearch(""); }}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: "7px 14px",
                  fontSize: 13,
                  background: m.id === value ? "var(--panel-2)" : "none",
                  border: "none",
                  cursor: "pointer",
                  color: "var(--ink)",
                }}
              >
                {m.name}
                <span className="mono" style={{ marginLeft: 8, fontSize: 11, color: "var(--ink-3)" }}>
                  用了 {m.usage_count} 次
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
