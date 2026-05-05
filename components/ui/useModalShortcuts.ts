"use client";

/**
 * useModalShortcuts —— 统一 modal 键盘 + 焦点行为
 *
 * 功能:
 *   1. ESC 键关闭
 *   2. 打开时自动聚焦 modal 内第一个可聚焦元素
 *   3. 关闭时还原焦点到打开前的元素
 *   4. 焦点陷阱: Tab / Shift+Tab 在 modal 容器内循环
 *
 * 用法:
 *   const containerRef = useModalShortcuts({ open, onClose });
 *   <div ref={containerRef} ...>...</div>
 *
 * trapFocus 默认 true; 传 false 可只要 ESC + 焦点还原。
 */

import * as React from "react";

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function useModalShortcuts<T extends HTMLElement = HTMLDivElement>(opts: {
  open: boolean;
  onClose: () => void;
  trapFocus?: boolean;
}): React.RefObject<T> {
  const { open, onClose, trapFocus = true } = opts;
  const containerRef = React.useRef<T>(null);
  // 记录打开前的焦点元素
  const previousFocusRef = React.useRef<Element | null>(null);

  // 打开时保存当前焦点 + 聚焦第一个可聚焦元素
  React.useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement;

    // RAF 让 DOM 稳定后再聚焦
    const raf = requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) return;
      const first = container.querySelector<HTMLElement>(FOCUSABLE);
      first?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [open]);

  // 关闭时还原焦点
  React.useEffect(() => {
    if (open) return;
    const prev = previousFocusRef.current;
    if (prev && prev instanceof HTMLElement) {
      prev.focus();
    }
    previousFocusRef.current = null;
  }, [open]);

  // ESC 关闭
  React.useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handler, { capture: true });
    return () => window.removeEventListener("keydown", handler, { capture: true });
  }, [open, onClose]);

  // 焦点陷阱
  React.useEffect(() => {
    if (!open || !trapFocus) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const container = containerRef.current;
      if (!container) return;
      const focusable = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey) {
        // Shift+Tab: 若当前在第一个,跳到最后
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        // Tab: 若当前在最后,跳到第一个
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, trapFocus]);

  return containerRef;
}
