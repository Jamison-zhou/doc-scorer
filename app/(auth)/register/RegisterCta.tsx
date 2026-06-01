"use client";

import * as React from "react";

export function RegisterCta({ children, disabled }: { children: React.ReactNode; disabled?: boolean }) {
  const [hovered, setHovered] = React.useState(false);
  return (
    <button
      type="submit"
      disabled={disabled}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        marginTop: 8,
        background: disabled ? "var(--ink-3)" : hovered ? "var(--terra, oklch(0.55 0.16 35))" : "var(--ink, oklch(0.20 0.030 280))",
        color: "var(--paper, oklch(0.975 0.012 75))",
        padding: "16px 24px",
        border: 0,
        borderRadius: 999,
        fontFamily: "var(--font-sans)",
        fontSize: 14.5,
        fontWeight: 500,
        cursor: disabled ? "wait" : "pointer",
        transition: "all 200ms",
        width: "100%",
        transform: hovered && !disabled ? "translateY(-2px)" : "none",
      }}
    >
      {children}
    </button>
  );
}
