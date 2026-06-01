"use client";

import * as React from "react";
import type { VerificationIssueResult } from "@/lib/domain/verificationTypes";
import { sevColor, sevLabel, sevSoftBg } from "./verificationViewModel";

export function AdoptionBar({ resolvedCount, total }: { resolvedCount: number; total: number }) {
  const pct = total > 0 ? Math.round((resolvedCount / total) * 100) : 0;
  const barColor =
    pct === 100
      ? "var(--sage)"
      : pct >= 50
        ? "oklch(0.55 0.12 175)"
        : "var(--terra)";

  return (
    <div style={{ width: "100%" }}>
      <div
        style={{
          height: 10,
          borderRadius: 99,
          background: "oklch(0.93 0.01 280)",
          overflow: "hidden",
          boxShadow: "inset 0 1px 2px oklch(0.20 0.04 280 / 0.08)",
        }}
      >
        <div
          style={{
            height: "100%",
            borderRadius: 99,
            width: `${pct}%`,
            background: `linear-gradient(90deg, ${barColor}, oklch(0.60 0.10 175))`,
            transition: "width 700ms cubic-bezier(0.4,0,0.2,1)",
          }}
        />
      </div>
      <div
        className="mono"
        style={{
          marginTop: 5,
          fontSize: 11,
          color: "var(--ink-3)",
          textAlign: "right",
        }}
      >
        {pct}% 已解决
      </div>
    </div>
  );
}

function IssueResultRow({ item }: { item: VerificationIssueResult }) {
  const isResolved = item.status === "resolved";
  const isCantTell = item.status === "cant_tell";

  const statusIcon = isResolved ? "✓" : isCantTell ? "?" : "✗";
  const statusColor = isResolved
    ? "var(--sage)"
    : isCantTell
      ? "var(--ink-3)"
      : sevColor(item.severity);
  const statusText = isResolved
    ? "已确认修复"
    : isCantTell
      ? "LLM 无法从本版文档中确认（已计入“未解决”）"
      : "本版仍存在该问题";

  return (
    <div
      style={{
        padding: "12px 16px",
        borderRadius: "var(--r)",
        background: isResolved
          ? "oklch(0.96 0.02 165 / 0.5)"
          : isCantTell
            ? "oklch(0.97 0.005 280 / 0.6)"
            : `${sevSoftBg(item.severity)}`,
        border: `1px solid ${
          isResolved
            ? "oklch(0.82 0.05 175)"
            : isCantTell
              ? "oklch(0.88 0.005 280)"
              : sevColor(item.severity) + "44"
        }`,
        display: "flex",
        flexDirection: "column",
        gap: 5,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span
          style={{
            fontFamily: "var(--font-display)",
            fontStyle: "italic",
            fontSize: 14.5,
            fontWeight: 600,
            color: "var(--ink)",
            flex: "1 1 auto",
          }}
        >
          「{item.issueTitle}」
        </span>
        {!isResolved && !isCantTell && (
          <span
            style={{
              fontSize: 10,
              fontFamily: "var(--font-mono)",
              fontWeight: 700,
              letterSpacing: "0.08em",
              padding: "2px 7px",
              borderRadius: 999,
              background: sevSoftBg(item.severity),
              color: sevColor(item.severity),
              border: `1px solid ${sevColor(item.severity)}55`,
              flexShrink: 0,
            }}
          >
            {sevLabel(item.severity)}
          </span>
        )}
      </div>

      <div
        style={{
          fontSize: 12.5,
          color: statusColor,
          display: "flex",
          alignItems: "flex-start",
          gap: 5,
        }}
      >
        <span style={{ fontWeight: 700, flexShrink: 0 }}>{statusIcon}</span>
        <span>{statusText}</span>
      </div>

      {item.evidence && (
        <div
          style={{
            marginTop: 2,
            fontSize: 12,
            color: "var(--ink-3)",
            fontStyle: "italic",
            lineHeight: 1.55,
            paddingLeft: 13,
            borderLeft: "2px solid oklch(0.86 0.018 75)",
          }}
        >
          原文依据：{item.evidence}
        </div>
      )}
    </div>
  );
}

export function IssueGroup({
  title,
  icon,
  iconColor,
  items,
  defaultOpen = true,
}: {
  title: string;
  icon: string;
  iconColor: string;
  items: VerificationIssueResult[];
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = React.useState(defaultOpen);

  if (items.length === 0) return null;

  return (
    <div
      className="at-card"
      style={{ padding: 0, overflow: "hidden" }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "14px 20px",
          background: "none",
          cursor: "pointer",
          borderBottom: open ? "1px solid var(--line)" : "none",
          textAlign: "left",
        }}
        aria-expanded={open}
      >
        <span style={{ fontSize: 15, color: iconColor }}>{icon}</span>
        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            color: iconColor,
            flex: "1 1 auto",
          }}
        >
          {title}
        </span>
        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: 11,
            color: "var(--ink-3)",
            background: "oklch(0.95 0.006 280)",
            borderRadius: 999,
            padding: "2px 9px",
          }}
        >
          {items.length}
        </span>
        <span
          style={{
            fontSize: 10,
            color: "var(--ink-3)",
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 200ms",
            marginLeft: 4,
          }}
        >
          ▾
        </span>
      </button>

      {open && (
        <div
          style={{
            padding: "14px 16px",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          {items.map((item) => (
            <IssueResultRow key={item.issueRef} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
