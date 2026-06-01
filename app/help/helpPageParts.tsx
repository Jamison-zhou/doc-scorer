import type { CSSProperties, ReactNode } from "react";
import type { HelpFigure, HelpNavItem } from "./helpPageModel";

export const anchorStyle: CSSProperties = {
  color: "var(--terra)",
  textDecoration: "none",
  borderBottom: "1px dotted var(--terra)",
};

export function Section({ item, children }: { item: HelpNavItem; children: ReactNode }) {
  return (
    <section id={item.id} style={{ marginBottom: 56, scrollMarginTop: 80 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 14, marginBottom: 18 }}>
        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: 12,
            letterSpacing: "0.16em",
            color: "var(--terra)",
          }}
        >
          §{item.sectionNumber}
        </span>
        <h2
          style={{
            fontFamily: "var(--font-display)",
            fontSize: 26,
            fontWeight: 400,
            margin: 0,
            color: "var(--ink)",
            letterSpacing: "-0.01em",
          }}
        >
          {item.title}
        </h2>
      </div>
      <div style={{ fontSize: 14.5, lineHeight: 1.8, color: "var(--ink-2)" }}>
        {children}
      </div>
    </section>
  );
}

export function Subhead({ children }: { children: ReactNode }) {
  return (
    <h3
      style={{
        fontFamily: "var(--font-display)",
        fontSize: 17,
        fontWeight: 500,
        margin: "24px 0 8px",
        color: "var(--ink)",
      }}
    >
      {children}
    </h3>
  );
}

export function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", gap: 14, marginBottom: 24 }}>
      <span
        style={{
          flexShrink: 0,
          width: 28,
          height: 28,
          borderRadius: 14,
          background: "var(--terra)",
          color: "var(--paper)",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "var(--font-mono)",
          fontSize: 12,
          fontWeight: 600,
          marginTop: 2,
        }}
      >
        {n}
      </span>
      <div style={{ flex: 1 }}>
        <Subhead>{title}</Subhead>
        {children}
      </div>
    </div>
  );
}

export function Figure({ src, alt }: HelpFigure) {
  return (
    <figure style={{ margin: "16px 0", padding: 0 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        style={{
          width: "100%",
          borderRadius: 10,
          border: "1px solid var(--line)",
          display: "block",
          background: "var(--paper-2)",
        }}
        loading="lazy"
      />
      <figcaption
        style={{
          fontSize: 11.5,
          color: "var(--ink-3)",
          textAlign: "center",
          marginTop: 6,
          fontFamily: "var(--font-mono)",
        }}
      >
        {alt}
      </figcaption>
    </figure>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        margin: "12px 0",
        padding: "10px 14px",
        background: "var(--paper-2)",
        border: "1px solid var(--line)",
        borderLeft: "3px solid var(--terra)",
        borderRadius: 8,
        fontSize: 13,
        color: "var(--ink-2)",
        lineHeight: 1.6,
      }}
    >
      <span style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, letterSpacing: "0.14em", color: "var(--terra)", marginRight: 8 }}>
        提示
      </span>
      {children}
    </div>
  );
}

export function Q({ q, children }: { q: string; children: ReactNode }) {
  return (
    <div style={{ marginBottom: 24, paddingBottom: 18, borderBottom: "1px dashed var(--line)" }}>
      <div style={{ fontWeight: 500, fontSize: 15, color: "var(--ink)", marginBottom: 6 }}>
        问:{q}
      </div>
      <div style={{ color: "var(--ink-2)" }}>{children}</div>
    </div>
  );
}
