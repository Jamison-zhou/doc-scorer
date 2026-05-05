"use client";

/**
 * CommandPalette — 全局 ⌘K 命令面板
 *
 * 触发方式:
 *   1. 键盘 ⌘K (Mac) / Ctrl+K (Win)
 *   2. 全局 CustomEvent("openCmdPalette")  — 顶栏按钮发
 *
 * 功能:
 *   - 输入 debounce 200ms → GET /api/admin/search?q=<keyword>
 *   - 结果按 type 分组: 用户 / 案例 / 文件 / 运行
 *   - ↑↓ 移动 activeIndex, Enter 跳转, Esc 关闭
 *   - 关闭时还原焦点
 *
 * 零依赖 — 纯 React + fetch。
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import type { SearchResult } from "@/app/api/admin/search/route";

// ── 分组标签 ──────────────────────────────────────────────────────────────────

const TYPE_LABEL: Record<SearchResult["type"], string> = {
  user: "用户",
  case: "案例",
  file: "文件",
  run: "运行记录",
};

const TYPE_ICON: Record<SearchResult["type"], string> = {
  user: "👤",
  case: "📋",
  file: "📄",
  run: "⚙️",
};

// ── 主组件 ───────────────────────────────────────────────────────────────────

export function CommandPalette() {
  const router = useRouter();

  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<SearchResult[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(0);

  const inputRef = React.useRef<HTMLInputElement>(null);
  const prevFocusRef = React.useRef<Element | null>(null);
  const debounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── 打开 / 关闭 ────────────────────────────────────────────────────────────

  const openPalette = React.useCallback(() => {
    prevFocusRef.current = document.activeElement;
    setOpen(true);
    setQuery("");
    setResults([]);
    setActiveIndex(0);
  }, []);

  const closePalette = React.useCallback(() => {
    setOpen(false);
    setQuery("");
    setResults([]);
    // 还原焦点
    if (prevFocusRef.current instanceof HTMLElement) {
      prevFocusRef.current.focus();
    }
  }, []);

  // ── 全局键盘 + CustomEvent 监听 ────────────────────────────────────────────

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().includes("MAC");
      const trigger = isMac ? e.metaKey && e.key === "k" : e.ctrlKey && e.key === "k";
      if (trigger) {
        e.preventDefault();
        openPalette();
      }
    };

    const onCustomEvent = () => openPalette();

    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("openCmdPalette", onCustomEvent);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("openCmdPalette", onCustomEvent);
    };
  }, [openPalette]);

  // ── 聚焦 input ─────────────────────────────────────────────────────────────

  React.useEffect(() => {
    if (open) {
      // 等 DOM 渲染后聚焦
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  // ── Debounce 搜索 ──────────────────────────────────────────────────────────

  React.useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!query.trim()) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/admin/search?q=${encodeURIComponent(query.trim())}&limit=20`,
        );
        if (res.ok) {
          const data = (await res.json()) as { results: SearchResult[] };
          setResults(data.results ?? []);
          setActiveIndex(0);
        }
      } catch {
        // 网络错误静默
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  // ── 面板内键盘导航 ─────────────────────────────────────────────────────────

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closePalette();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, results.length - 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
      return;
    }
    if (e.key === "Enter" && results.length > 0) {
      e.preventDefault();
      const target = results[activeIndex];
      if (target) {
        router.push(target.href);
        closePalette();
      }
      return;
    }
  };

  // ── 分组 ───────────────────────────────────────────────────────────────────

  const grouped = React.useMemo(() => {
    const order: SearchResult["type"][] = ["user", "case", "file", "run"];
    return order
      .map((type) => ({
        type,
        items: results.filter((r) => r.type === type),
      }))
      .filter((g) => g.items.length > 0);
  }, [results]);

  // 扁平索引映射 (用于 activeIndex)
  const flatResults = React.useMemo(() => results, [results]);

  if (!open) return null;

  return (
    <>
      {/* 遮罩 */}
      <div
        onClick={closePalette}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.4)",
          zIndex: 9998,
          backdropFilter: "blur(2px)",
        }}
        aria-hidden
      />

      {/* 面板 */}
      <div
        role="dialog"
        aria-modal
        aria-label="全局搜索"
        style={{
          position: "fixed",
          top: "15vh",
          left: "50%",
          transform: "translateX(-50%)",
          width: "min(600px, 92vw)",
          background: "var(--panel)",
          border: "1px solid var(--line)",
          borderRadius: "var(--r-lg, 12px)",
          boxShadow: "var(--shadow-pop, 0 8px 40px rgba(0,0,0,0.22))",
          zIndex: 9999,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          maxHeight: "70vh",
        }}
      >
        {/* 搜索框 */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "12px 16px",
            borderBottom: "1px solid var(--line)",
          }}
        >
          <span style={{ fontSize: 16, opacity: 0.5 }}>🔍</span>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="搜索用户、案例、文件、运行记录…"
            style={{
              flex: 1,
              border: "none",
              outline: "none",
              background: "transparent",
              fontSize: 15,
              color: "var(--ink)",
            }}
            spellCheck={false}
            autoComplete="off"
          />
          {loading && (
            <span
              style={{
                fontSize: 11,
                color: "var(--ink-3)",
                animation: "pulse 1s infinite",
              }}
            >
              搜索中…
            </span>
          )}
          <kbd
            style={{
              fontSize: 10,
              padding: "2px 6px",
              border: "1px solid var(--line)",
              borderRadius: 4,
              color: "var(--ink-3)",
              background: "var(--hover)",
            }}
          >
            Esc
          </kbd>
        </div>

        {/* 结果列表 */}
        <div style={{ overflowY: "auto", flex: 1 }}>
          {!query.trim() && (
            <div
              style={{
                padding: "24px 16px",
                textAlign: "center",
                color: "var(--ink-3)",
                fontSize: 13,
              }}
            >
              输入关键词搜索用户、案例、文件…
            </div>
          )}

          {query.trim() && !loading && results.length === 0 && (
            <div
              style={{
                padding: "24px 16px",
                textAlign: "center",
                color: "var(--ink-3)",
                fontSize: 13,
              }}
            >
              未找到匹配结果
            </div>
          )}

          {grouped.map(({ type, items }) => (
            <div key={type}>
              {/* 分组标题 */}
              <div
                style={{
                  padding: "6px 16px 4px",
                  fontSize: 11,
                  fontWeight: 600,
                  color: "var(--ink-3)",
                  letterSpacing: "0.05em",
                  textTransform: "uppercase",
                  borderTop: "1px solid var(--line)",
                }}
              >
                {TYPE_LABEL[type]}
              </div>

              {items.map((item) => {
                const flatIdx = flatResults.indexOf(item);
                const isActive = flatIdx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      router.push(item.href);
                      closePalette();
                    }}
                    onMouseEnter={() => setActiveIndex(flatIdx)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      width: "100%",
                      padding: "9px 16px",
                      textAlign: "left",
                      background: isActive ? "var(--hover)" : "transparent",
                      border: "none",
                      cursor: "pointer",
                      color: "var(--ink)",
                    }}
                  >
                    <span style={{ fontSize: 15, flexShrink: 0 }}>{TYPE_ICON[type]}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span
                        style={{
                          display: "block",
                          fontSize: 13.5,
                          fontWeight: 500,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          color: isActive ? "var(--brand)" : "var(--ink)",
                        }}
                      >
                        {item.title}
                      </span>
                      {item.subtitle && (
                        <span
                          style={{
                            display: "block",
                            fontSize: 11.5,
                            color: "var(--ink-3)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {item.subtitle}
                        </span>
                      )}
                    </span>
                    {isActive && (
                      <kbd
                        style={{
                          fontSize: 10,
                          padding: "1px 5px",
                          border: "1px solid var(--line)",
                          borderRadius: 3,
                          color: "var(--ink-3)",
                          background: "var(--bg)",
                          flexShrink: 0,
                        }}
                      >
                        ↵
                      </kbd>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* 底部快捷键提示 */}
        {results.length > 0 && (
          <div
            style={{
              display: "flex",
              gap: 16,
              padding: "8px 16px",
              borderTop: "1px solid var(--line)",
              fontSize: 11,
              color: "var(--ink-3)",
            }}
          >
            <span>
              <kbd style={kbdStyle}>↑</kbd>
              <kbd style={kbdStyle}>↓</kbd> 导航
            </span>
            <span>
              <kbd style={kbdStyle}>↵</kbd> 跳转
            </span>
            <span>
              <kbd style={kbdStyle}>Esc</kbd> 关闭
            </span>
          </div>
        )}
      </div>
    </>
  );
}

const kbdStyle: React.CSSProperties = {
  display: "inline-block",
  padding: "1px 5px",
  border: "1px solid var(--line)",
  borderRadius: 3,
  fontSize: 10,
  marginRight: 2,
  background: "var(--hover)",
};
