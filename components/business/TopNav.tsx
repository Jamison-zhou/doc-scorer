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
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { AnimatedSparkle } from "@/components/ui/AnimatedSparkle";

interface QuotaInfo {
  used: number;
  limit: number;
  remaining: number | null;
}

interface Props {
  userName: string;
  userEmail: string;
  userRole: string; // 兼容 RBAC 多角色 (presales/product/product_new/region_pm/standards_pm/director/admin)
  /** 自定义头像 URL — 有则渲染 <img>, 无则字母色块 fallback */
  userAvatarUrl?: string | null;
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

export function TopNav({ userName, userEmail, userRole, userAvatarUrl, quota }: Props) {
  const pathname = usePathname() ?? "";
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
      data-business-shell="true"
      style={{
        position: "sticky",
        top: 0,
        zIndex: 40,
        background: "oklch(0.97 0.012 75 / 0.85)",
        WebkitBackdropFilter: "blur(12px)",
        backdropFilter: "blur(12px)",
        borderBottom: "1px solid var(--line)",
        height: 56,
        flexShrink: 0,
      }}
    >
      <div
        style={{
          // padding: 0 16px → 跟管理端 .top 完全一致, 这样右上角 chip 横向位置对齐
          padding: "0 16px",
          height: "100%",
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        {/* brand · ✦ + Fraunces wordmark */}
        <Link
          href="/"
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 6,
            color: "var(--ink)",
            textDecoration: "none",
            fontFamily: "var(--font-display)",
            fontSize: 22,
            fontWeight: 500,
            letterSpacing: "-0.02em",
          }}
        >
          <AnimatedSparkle size={20} color="var(--terra)" />
          doc-scorer
        </Link>
        <span
          style={{
            color: "var(--ink-4)",
            fontFamily: "var(--font-display)",
            fontSize: 16,
            fontStyle: "italic",
            marginLeft: 4,
          }}
        >
          · The Atelier
        </span>

        <span style={{ flex: 1 }} />

        {/* 今日配额 pill — 无上限时不显示 */}
        {quota && Number.isFinite(quota.limit) && (
          <span
            style={{
              fontSize: 12,
              fontFamily: "var(--font-mono)",
              padding: "6px 12px",
              borderRadius: 999,
              border: "1px solid",
              borderColor: quota.remaining != null && quota.remaining <= 5 ? "var(--terra)" : "var(--line)",
              color: quota.remaining != null && quota.remaining <= 5 ? "var(--terra)" : "var(--ink-2)",
              background: quota.remaining != null && quota.remaining <= 5 ? "var(--terra-soft)" : "oklch(1 0 0 / 0.6)",
              whiteSpace: "nowrap",
              letterSpacing: "0.04em",
            }}
            title={`今日已用 ${quota.used}/${quota.limit}${quota.remaining != null ? `,剩余 ${quota.remaining}` : ""}`}
          >
            今日 {quota.used} / {quota.limit}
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
            style={{
              border: "1px solid transparent",
              borderRadius: "999px",
              padding: "2px 8px 2px 2px",
            }}
          >
            {userAvatarUrl ? (
              <span
                className="at-avatar"
                style={{ width: 28, height: 28, padding: 0, overflow: "hidden", background: "var(--paper-2)" }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={userAvatarUrl}
                  alt={userName}
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              </span>
            ) : (
              <span className="at-avatar" style={{ width: 28, height: 28, fontSize: 11 }}>
                {avatarText(userName, userEmail)}
              </span>
            )}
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

              {pathname !== "/" && (
                <Link
                  href="/"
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
                  → 主页（上传/报告）
                </Link>
              )}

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
              <Link
                href="/help"
                role="menuitem"
                onClick={() => setOpen(false)}
                style={{
                  display: "block",
                  padding: "9px 14px",
                  fontSize: 12.5,
                  color: "var(--ink-2)",
                  textDecoration: "none",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "var(--hover)")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                使用说明
              </Link>
              <Link
                href="/about"
                role="menuitem"
                onClick={() => setOpen(false)}
                style={{
                  display: "block",
                  padding: "9px 14px",
                  fontSize: 12.5,
                  color: "var(--ink-2)",
                  textDecoration: "none",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "var(--hover)")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                关于
              </Link>
              {userRole !== "presales" && (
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
                  // 用 window.location.origin 兜底, 防 NEXTAUTH_URL 配错把用户踢到 localhost
                  signOut({ callbackUrl: `${window.location.origin}/login` });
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
