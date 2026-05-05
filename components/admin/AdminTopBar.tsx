"use client";

/**
 * AdminTopBar —— /admin 顶部 48px(Client Component)
 *
 * 三段:
 *   1. 面包屑 (从 pathname 反推)
 *   2. ⌘K 搜索按钮 (静态占位,后续接全局命令面板)
 *   3. 用户 chip + 下拉菜单:[→ 业务端] / [我的历史] / [账号设置] / 退出
 *      跨端跳转入口在这里 (跟业务端 TopNav 的 [→ 管理后台] 对称)
 */

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

const PATH_LABEL: Record<string, string> = {
  "": "管理后台",
  admin: "管理后台",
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
};

function deriveCrumbs(pathname: string): string[] {
  const segs = pathname.split("/").filter(Boolean);
  if (segs[0] !== "admin") return ["管理后台"];
  if (segs.length === 1) return ["管理后台", "概览"];
  return segs.map((s, i) => {
    if (i === 0) return "管理后台";
    return PATH_LABEL[s] ?? s;
  });
}

function avatarText(name: string, email: string): string {
  const src = name || email || "?";
  return src.slice(0, 2).toUpperCase();
}

interface Props {
  userName: string;
  userEmail: string;
}

export function AdminTopBar({ userName, userEmail }: Props) {
  const pathname = usePathname() ?? "";
  const crumbs = deriveCrumbs(pathname);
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
    <header className="top">
      <div className="crumbs">
        {crumbs.map((c, i) => (
          <React.Fragment key={i}>
            {i > 0 && <span className="sep">/</span>}
            {i === crumbs.length - 1 ? <b>{c}</b> : <span>{c}</span>}
          </React.Fragment>
        ))}
      </div>
      <div className="spacer" />

      {/* ⌘K 搜索触发按钮 */}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent("openCmdPalette"))}
        title="全局搜索 (⌘K / Ctrl+K)"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "4px 10px",
          marginRight: 8,
          border: "1px solid var(--line)",
          borderRadius: "var(--r-md)",
          background: "var(--hover)",
          color: "var(--ink-3)",
          cursor: "pointer",
          fontSize: 12,
          height: 30,
          whiteSpace: "nowrap",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = "var(--brand)";
          e.currentTarget.style.color = "var(--ink)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = "var(--line)";
          e.currentTarget.style.color = "var(--ink-3)";
        }}
      >
        <span>🔍</span>
        <span>搜索</span>
        <kbd
          style={{
            fontSize: 10,
            padding: "1px 5px",
            border: "1px solid var(--line)",
            borderRadius: 3,
            background: "var(--panel)",
          }}
        >
          ⌘K
        </kbd>
      </button>

      <div ref={ref} style={{ position: "relative" }}>
        <button
          className="user-chip"
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open}
          title="点击展开账号菜单"
        >
          <span className="av">{av}</span>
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
              marginTop: 6,
              width: 220,
              background: "var(--panel)",
              border: "1px solid var(--line)",
              borderRadius: "var(--r-md)",
              overflow: "hidden",
              boxShadow: "var(--shadow-pop)",
              zIndex: 50,
            }}
          >
            <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--line)" }}>
              <div style={{ fontSize: 13, fontWeight: 500, color: "var(--ink)" }}>{userName}</div>
              <div className="mono" style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 2 }}>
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
