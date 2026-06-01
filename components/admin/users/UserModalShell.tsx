"use client";

import * as React from "react";
import { useModalShortcuts } from "@/components/ui/useModalShortcuts";
import { I } from "./UserTableIcons";

export function UserModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const containerRef = useModalShortcuts<HTMLDivElement>({ open: true, onClose });
  return (
    <div
      className="modal-mask"
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 100, background: "oklch(0.20 0.02 260 / 0.32)", display: "grid", placeItems: "center", padding: "40px 20px" }}
    >
      <div ref={containerRef} className="at-card modal" onClick={(e) => e.stopPropagation()} style={{ minWidth: 420, maxWidth: 560, width: "100%", padding: 0 }}>
        <div className="modal-head" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 22px", borderBottom: "1px solid var(--line)" }}>
          <h3 style={{ margin: 0, fontFamily: "var(--font-display)", fontWeight: 400, fontSize: 20 }}>{title}</h3>
          <button className="at-btn" type="button" onClick={onClose} style={{ padding: "6px 10px", fontSize: 12 }}>
            {I.x}
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
