"use client";

/**
 * AdminTopBar —— /admin 顶部 48px(Client Component)
 *
 * 三段:
 *   1. 面包屑 (从 pathname 反推)
 *   2. ⌘K 搜索按钮 (静态占位,后续接全局命令面板)
 *   3. 用户 chip + 下拉菜单:[→ 业务端] / [我的历史] / [账号设置] / 退出
 *      跨端跳转入口在这里 (跟业务端 TopNav 的 [→ 管理后台] 对称)
 *
 * Atelier 视觉: ✦ doc-scorer / 斜体 section + 磨砂玻璃顶栏 + at-avatar
 */

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

const PATH_LABEL: Record<string, string> = {
  "": "管理后台",
  admin: "概览",
  users: "用户管理",
  runlogs: "运行日志",
  dictionaries: "字典维护",
  llm: "AI 配置",
  samples: "样本与回归",
  detectors: "检测项健康度",
  snapshots: "配置快照",
  usage: "用量与账单",
  maintenance: "数据清理与维护",
  quotas: "配额",
  cases: "项目案例库",
  "standard-modules": "标准系统",
  roster: "员工花名册",
  settings: "系统设置",
  "role-reference": "角色权限对照",
};

function deriveSectionName(pathname: string): string {
  const segs = pathname.split("/").filter(Boolean);
  if (segs.length <= 1) return "概览";
  const last = segs[segs.length - 1];
  return PATH_LABEL[last] ?? last;
}

function avatarText(name: string, email: string): string {
  const src = name || email || "?";
  return src.slice(0, 2).toUpperCase();
}

interface Props {
  userName: string;
  userEmail: string;
  /** 自定义头像 URL — 有则渲染 <img>, 无则字母色块 fallback */
  userAvatarUrl?: string | null;
}

export function AdminTopBar({ userName, userEmail, userAvatarUrl }: Props) {
  const pathname = usePathname() ?? "";
  const sectionName = deriveSectionName(pathname);
  const av = avatarText(userName, userEmail);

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
      className="top"
      style={{
        background: "oklch(1 0 0 / 0.72)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        borderBottom: "1px solid var(--line)",
        // 关键: backdrop-filter 自建 stacking context, 必须给 header 一个高 z-index
        // 否则 main 区里 .at-card 的 backdrop-filter 也会建 ctx, 内部 dropdown 永远盖不过 main
        position: "relative",
        zIndex: 40,
      }}
    >
      {/* 左侧: section name only — brand area shows ✦ doc-scorer */}
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span
          style={{
            color: "var(--ink-4)",
            fontFamily: "var(--font-mono)",
            fontSize: 13,
          }}
        >
          /
        </span>
        <span
          style={{
            fontFamily: "var(--font-display)",
            fontStyle: "italic",
            fontSize: 15,
            color: "var(--ink-2)",
          }}
        >
          {sectionName}
        </span>
      </div>

      <div className="spacer" />

      {/* 本周 / 本月 / 本季 pill buttons (装饰性,仅在概览页直观展示范围切换入口) */}
      <div style={{ display: "flex", gap: 4, marginRight: 10 }}>
        {(["本周", "本月", "本季"] as const).map((label) => (
          <button
            key={label}
            type="button"
            title={label}
            style={{
              padding: "5px 12px",
              fontSize: 12,
              fontFamily: "var(--font-sans)",
              fontWeight: 500,
              border: "1px solid var(--line)",
              borderRadius: "999px",
              background: label === "本月" ? "var(--ink)" : "oklch(1 0 0 / 0.6)",
              color: label === "本月" ? "var(--paper)" : "var(--ink-2)",
              cursor: "pointer",
              transition: "all 180ms",
            }}
            onMouseEnter={(e) => {
              if (label !== "本月") {
                e.currentTarget.style.background = "var(--paper)";
                e.currentTarget.style.borderColor = "var(--ink)";
              }
            }}
            onMouseLeave={(e) => {
              if (label !== "本月") {
                e.currentTarget.style.background = "oklch(1 0 0 / 0.6)";
                e.currentTarget.style.borderColor = "var(--line)";
              }
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ⌘K 搜索触发按钮 */}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent("openCmdPalette"))}
        title="全局搜索 (⌘K / Ctrl+K)"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "4px 12px",
          marginRight: 6,
          border: "1px solid var(--line)",
          borderRadius: "999px",
          background: "oklch(1 0 0 / 0.6)",
          color: "var(--ink-3)",
          cursor: "pointer",
          fontSize: 11.5,
          height: 30,
          whiteSpace: "nowrap",
          fontFamily: "var(--font-mono)",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = "var(--terra)";
          e.currentTarget.style.color = "var(--ink)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = "var(--line)";
          e.currentTarget.style.color = "var(--ink-3)";
        }}
      >
        <span style={{ fontSize: 12 }}>⌘K</span>
        <span>搜索</span>
      </button>

      <div ref={ref} style={{ position: "relative" }}>
        <button
          className="user-chip"
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open}
          title="点击展开账号菜单"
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
              {av}
            </span>
          )}
          <span className="meta" style={{ marginLeft: 6 }}>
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
              marginTop: 6,
              width: 220,
              background: "oklch(1 0 0 / 0.92)",
              backdropFilter: "blur(16px)",
              WebkitBackdropFilter: "blur(16px)",
              border: "1px solid var(--line)",
              borderRadius: "var(--r-md)",
              overflow: "hidden",
              boxShadow: "var(--shadow-pop)",
              zIndex: 50,
            }}
          >
            <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--line)" }}>
              <div style={{ fontSize: 13, fontWeight: 500, color: "var(--ink)" }}>{userName}</div>
              <div
                className="mono"
                style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 2 }}
              >
                {userEmail}
              </div>
              <div style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 4 }}>当前在管理端</div>
            </div>

            <MenuLink href="/" onClick={() => setOpen(false)} primary>
              → 业务端(上传 / 报告)
            </MenuLink>
            <MenuLink href="/history" onClick={() => setOpen(false)}>
              我的历史
            </MenuLink>
            <MenuLink href="/me" onClick={() => setOpen(false)}>
              账号设置
            </MenuLink>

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
    </header>
  );
}

function MenuLink({
  href,
  onClick,
  primary,
  children,
}: {
  href: string;
  onClick: () => void;
  primary?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      role="menuitem"
      onClick={onClick}
      style={{
        display: "block",
        padding: "9px 14px",
        fontSize: 12.5,
        color: "var(--ink)",
        textDecoration: "none",
        fontWeight: primary ? 500 : 400,
      }}
      onMouseEnter={(e) => (e.currentTarget.style.background = "var(--hover)")}
      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
    >
      {children}
    </Link>
  );
}
