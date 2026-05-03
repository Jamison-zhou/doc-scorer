"use client";

import * as React from "react";
import { createPortal } from "react-dom";

/* ------------------------------------------------------------------ *
 * Toast —— 极简自写 toast,不引入 react-hot-toast 等库
 *
 * 设计:
 *  - 顶部居中,白底深字,不抢屏
 *  - 自动消失 2.5s
 *  - 同时多个堆叠(队列)
 *  - 教官式克制:无 emoji 庆祝,无图标,纯文字
 *  - aria-live="polite" 让屏幕阅读器读出
 * ------------------------------------------------------------------ */

type ToastType = "info" | "success" | "error";

interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

interface ToastContextValue {
  show: (message: string, type?: ToastType) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}

const TOAST_DURATION_MS = 2500;

const typeClassMap: Record<ToastType, string> = {
  info: "bg-surface text-ink border-rule",
  success: "bg-surface text-ok border-ok/30",
  error: "bg-surface text-bad border-bad/30",
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const [mounted, setMounted] = React.useState(false);
  const idRef = React.useRef(0);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const show = React.useCallback((message: string, type: ToastType = "info") => {
    const id = ++idRef.current;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, TOAST_DURATION_MS);
  }, []);

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      {mounted &&
        createPortal(
          <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 pointer-events-none">
            {toasts.map((t) => (
              <div
                key={t.id}
                role="status"
                aria-live="polite"
                className={[
                  "pointer-events-auto",
                  "px-4 py-2.5 rounded-lg border text-sm font-medium tracking-tight",
                  "transition-all duration-200 ease-out-quart",
                  typeClassMap[t.type],
                ].join(" ")}
              >
                {t.message}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </ToastContext.Provider>
  );
}
