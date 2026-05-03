import * as React from "react";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
  inset?: boolean;
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ padded = true, inset = false, className, children, ...rest }, ref) => {
    return (
      <div
        ref={ref}
        className={[
          "rounded-lg border border-rule",
          inset ? "bg-surface-2" : "bg-surface",
          padded && "p-6",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        {...rest}
      >
        {children}
      </div>
    );
  },
);
Card.displayName = "Card";
