"use client";

/**
 * TopNav —— 业务端顶部导航 (P4 Phase 4 重写,统一 design.css 风格)
 *
 * 设计:
 *   - 48px 高,sticky top,暖 cream 底 + 1px 底边 (跟 admin 一致语汇)
 *   - 左:brand mark + "doc-scorer" wordmark + 标语
 *   - 右:用户 chip (头像 + 邮箱) → 点击下拉:身份卡 + admin 入口 + 退出
 *
 * 业务端唯一 nav,首页 + 报告页都用。/login + /register 不用此 nav。
 * Admin 用 admin/layout.tsx 的 sidebar+topbar 套件。
 */

import * as React from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";

interface QuotaInfo {
  used: number;
  limit: number;
  remaining: number;
}

interface Props {
  userName: string;
  userEmail: string;
  userRole: string; // 兼容 RBAC 多角色 (presales/product/product_new/region_pm/standards_pm/director/admin)
  /** 今日配额信息,有则显示顶栏 badge */
  quota?: QuotaInfo;
}

const ROLE_LABEL: Record<string, string> = {
  presales: "售前",
  pm: "PM",
  director: "总监",
  admin: "管理员",
  // legacy 已合并到 pm
  product: "PM",
  product_new: "PM",
  region_pm: "PM",
  standards_pm: "PM",
};

function avatarText(name: string, email: string): string {
  return (name || email || "?").slice(0, 2).toUpperCase();
}

export function TopNav({ userName, userEmail, userRole, quota }: Props) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  return (
    <header
      style={{
        position: "sticky",
        top: 0,
        zIndex: 30,
        background: "var(--panel)",
        borderBottom: "1px solid var(--line)",
        height: 48,
      }}
    >
      <div
        style={{
          maxWidth: 1280,
          margin: "0 auto",
          padding: "0 24px",
          height: "100%",
          display: "flex",
          alignItems: "center",
          gap: 16,
        }}
      >
        {/* brand */}
        <Link
          href="/"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            color: "var(--ink)",
            textDecoration: "none",
            fontSize: 13,
            fontWeight: 600,
            letterSpacing: "-0.01em",
          }}
        >
          <span
            style={{
              width: 18,
              height: 18,
              borderRadius: 5,
              background: "var(--ink)",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
            }}
            aria-hidden="true"
          >
            <span
              style={{
                width: 4,
                height: 4,
                borderRadius: "50%",
                background: "oklch(1 0 0)",
                boxShadow: "5px 0 0 oklch(1 0 0)",
                display: "block",
                marginLeft: -2,
              }}
            />
          </span>
          doc-scorer
        </Link>
        <span
          className="muted-2"
          style={{
            fontSize: 11.5,
            fontFamily: "var(--font-mono)",
            color: "var(--ink-4)",
          }}
        >
          · 售前文档预审
        </span>

        <span style={{ flex: 1 }} />

        {/* 今日配额 badge — 无上限时不显示 (避免视觉噪声) */}
        {quota && Number.isFinite(quota.limit) && (
          <span
            style={{
              fontSize: 11.5,
              fontFamily: "var(--font-mono)",
              padding: "2px 8px",
              borderRadius: 99,
              border: "1px solid",
              borderColor: quota.remaining <= 5 ? "oklch(0.7 0.14 60)" : "var(--line)",
              color: quota.remaining <= 5 ? "oklch(0.5 0.14 60)" : "var(--ink-3)",
              background: quota.remaining <= 5 ? "oklch(0.98 0.04 80)" : "transparent",
              whiteSpace: "nowrap",
            }}
            title={`今日已用 ${quota.used}/${quota.limit},剩余 ${quota.remaining}`}
          >
            今日 {quota.used}/{quota.limit}
          </span>
        )}

        {/* user chip + dropdown */}
        <div ref={ref} style={{ position: "relative" }}>
          <button
            type="button"
            className="user-chip"
            onClick={() => setOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={open}
          >
            <span className="av">{avatarText(userName, userEmail)}</span>
            <span className="meta">
              <b>{userName}</b>
              <span>{userEmail}</span>
            </span>
          </button>

          {open && (
            <div
              role="menu"
              style={{
                position: "absolute",
                right: 0,
                top: "100%",
                marginTop: 8,
                width: 240,
                background: "var(--panel)",
                border: "1px solid var(--line)",
                borderRadius: "var(--r-md)",
                overflow: "hidden",
                boxShadow: "var(--shadow-pop)",
                zIndex: 50,
              }}
            >
              <div
                style={{
                  padding: "12px 14px",
                  borderBottom: "1px solid var(--line)",
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 500, color: "var(--ink)" }}>
                  {userName}
                </div>
                <div className="mono" style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 2 }}>
                  {userEmail}
                </div>
                <div style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 6 }}>
                  {ROLE_LABEL[userRole]}
                </div>
              </div>

              <Link
                href="/me"
                role="menuitem"
                onClick={() => setOpen(false)}
                style={{
                  display: "block",
                  padding: "9px 14px",
                  fontSize: 12.5,
                  color: "var(--ink)",
                  textDecoration: "none",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "var(--hover)")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                账号设置
              </Link>
              <Link
                href="/history"
                role="menuitem"
                onClick={() => setOpen(false)}
                style={{
                  display: "block",
                  padding: "9px 14px",
                  fontSize: 12.5,
                  color: "var(--ink)",
                  textDecoration: "none",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "var(--hover)")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                我的历史
              </Link>
              {userRole === "admin" && (
                <Link
                  href="/admin"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  style={{
                    display: "block",
                    padding: "9px 14px",
                    fontSize: 12.5,
                    color: "var(--ink)",
                    textDecoration: "none",
                    borderTop: "1px solid var(--line)",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "var(--hover)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  → 管理后台
                </Link>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  signOut({ callbackUrl: "/login" });
                }}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: "9px 14px",
                  fontSize: 12.5,
                  color: "var(--danger)",
                  background: "transparent",
                  border: 0,
                  borderTop: "1px solid var(--line)",
                  cursor: "pointer",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "var(--hover)")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                退出登录
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
