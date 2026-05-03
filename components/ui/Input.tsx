import * as React from "react";

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  error?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ error, className, ...rest }, ref) => {
    return (
      <input
        ref={ref}
        aria-invalid={error || undefined}
        className={[
          "w-full h-9 px-3 bg-surface text-sm text-ink",
          "border rounded-md",
          error ? "border-bad" : "border-rule focus:border-ink",
          "focus:outline-none",
          "transition-colors duration-150 ease-out-quart",
          "placeholder:text-ink-mute",
          "disabled:bg-surface-2 disabled:text-ink-mute disabled:cursor-not-allowed",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        {...rest}
      />
    );
  },
);
Input.displayName = "Input";
