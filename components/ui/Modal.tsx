"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Button } from "./Button";

/* ------------------------------------------------------------------ *
 * Modal —— 确认对话框
 *
 * 设计:
 *  - backdrop 用 ink 半透明 + 1px blur(轻量,不是 glassmorphism)
 *  - ESC 关闭 / 点 backdrop 关闭(用按钮元素提供 a11y)
 *  - role="dialog" + aria-modal + aria-labelledby
 *  - 主按钮永远在右(中文/西方阅读顺序的 primary action)
 *  - 用现有 Button 组件,保持 vocabulary 一致
 * ------------------------------------------------------------------ */

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm?: () => void;
  variant?: "default" | "danger";
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  confirmLabel = "确认",
  cancelLabel = "取消",
  onConfirm,
  variant = "default",
}: ModalProps) {
  const [mounted, setMounted] = React.useState(false);
  const titleId = React.useId();

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  // 防止背景滚动
  React.useEffect(() => {
    if (!open) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [open]);

  if (!mounted || !open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        aria-label="关闭"
        onClick={onClose}
        className="absolute inset-0 bg-ink/40 backdrop-blur-[1px] cursor-default"
      />
      <div className="relative w-full max-w-md bg-surface border border-rule rounded-lg p-6">
        <h2 id={titleId} className="text-lg font-semibold tracking-tight text-ink">
          {title}
        </h2>
        {description && <p className="mt-2 text-sm text-ink-soft">{description}</p>}
        {children && <div className="mt-4">{children}</div>}
        <div className="mt-6 flex gap-3 justify-end">
          <Button variant="ghost" size="md" onClick={onClose}>
            {cancelLabel}
          </Button>
          {onConfirm && (
            <Button
              variant={variant === "danger" ? "danger" : "primary"}
              size="md"
              onClick={() => {
                onConfirm();
                onClose();
              }}
            >
              {confirmLabel}
            </Button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
