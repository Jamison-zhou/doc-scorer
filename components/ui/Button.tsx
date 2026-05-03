import * as React from "react";
import { Spinner } from "./Spinner";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  fullWidth?: boolean;
}

const variantClasses: Record<Variant, string> = {
  primary:
    "bg-ink text-surface hover:bg-ink-soft active:bg-ink/95 disabled:bg-ink-faint disabled:text-surface-2",
  secondary:
    "bg-surface-2 text-ink hover:bg-surface-3 active:bg-rule disabled:opacity-50 disabled:cursor-not-allowed border border-rule",
  ghost:
    "bg-transparent text-ink hover:bg-surface-2 active:bg-surface-3 disabled:opacity-50 disabled:cursor-not-allowed",
  danger:
    "bg-bad text-surface hover:opacity-90 active:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed",
};

const sizeClasses: Record<Size, string> = {
  sm: "h-7 px-3 text-xs",
  md: "h-9 px-4 text-sm",
  lg: "h-11 px-6 text-base",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "secondary", size = "md", loading, disabled, fullWidth, children, className, ...rest }, ref) => {
    const cx = [
      "inline-flex items-center justify-center gap-2 rounded-full font-medium tracking-tight",
      "transition-colors duration-150 ease-out-quart",
      "focus-visible:outline-none",
      "select-none whitespace-nowrap",
      variantClasses[variant],
      sizeClasses[size],
      fullWidth && "w-full",
      loading && "cursor-wait",
      className,
    ]
      .filter(Boolean)
      .join(" ");

    return (
      <button ref={ref} disabled={disabled || loading} className={cx} {...rest}>
        {loading && <Spinner size="sm" />}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";
