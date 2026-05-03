"use client";

import * as React from "react";

/* ------------------------------------------------------------------ *
 * FloatingLabelInput —— 浮动标签输入框
 *
 * 实现关键(纯 CSS,无 JS 状态):
 *  - input 用 placeholder=" "(空格)技巧:
 *    - 空时:peer-placeholder-shown=true → label 居中
 *    - 有内容:peer-placeholder-shown=false → label 上浮
 *    - focus 时:peer-focus → label 强制上浮
 *  - transition 用 design token ease-out-quart 0.2s
 *  - 错误状态:边框 bad,label 不变色(避免颜色单通道传达,用文字 + role="alert")
 * ------------------------------------------------------------------ */

interface FloatingLabelInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size" | "placeholder"> {
  label: string;
  error?: string;
  hint?: string;
}

export const FloatingLabelInput = React.forwardRef<HTMLInputElement, FloatingLabelInputProps>(
  ({ label, error, hint, className, id, type = "text", ...rest }, ref) => {
    const generated = React.useId();
    const inputId = id ?? generated;
    const hasError = Boolean(error);
    const errId = `${inputId}-err`;
    const hintId = `${inputId}-hint`;

    return (
      <div className="w-full">
        <div
          className={[
            "relative w-full bg-surface",
            "border rounded-lg",
            hasError ? "border-bad" : "border-rule focus-within:border-ink",
            "transition-colors duration-200 ease-out-quart",
          ].join(" ")}
        >
          <input
            ref={ref}
            id={inputId}
            type={type}
            placeholder=" "
            aria-invalid={hasError || undefined}
            aria-describedby={error ? errId : hint ? hintId : undefined}
            className={[
              "peer w-full h-14 px-3.5 pt-5 pb-1 bg-transparent rounded-lg",
              "text-sm text-ink placeholder-transparent",
              "focus:outline-none",
              className,
            ]
              .filter(Boolean)
              .join(" ")}
            {...rest}
          />
          <label
            htmlFor={inputId}
            className={[
              "absolute left-3.5 transition-all duration-200 ease-out-quart pointer-events-none",
              "text-ink-soft",
              // 默认(已上浮:有内容或 focus)
              "top-1.5 translate-y-0 text-xs",
              // input 是空 placeholder 显示中 → label 居中变大
              "peer-placeholder-shown:top-1/2 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:text-sm",
              // focus 时强制上浮
              "peer-focus:top-1.5 peer-focus:translate-y-0 peer-focus:text-xs peer-focus:text-ink",
            ].join(" ")}
          >
            {label}
          </label>
        </div>
        {hint && !error && (
          <p id={hintId} className="mt-1.5 text-xs text-ink-mute">
            {hint}
          </p>
        )}
        {error && (
          <p id={errId} className="mt-1.5 text-xs text-bad font-medium" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  },
);
FloatingLabelInput.displayName = "FloatingLabelInput";
