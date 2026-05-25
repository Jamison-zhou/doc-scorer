"use client";

/**
 * AdminSidebar —— /admin 左侧导航(Client Component)
 *
 * 240px 宽,4 分组(概览 / 运营 / 调优 / P5),用 usePathname 判 active。
 * 每项可有 icon + label + 数字角标 (n) 或 P5 标签。
 * 底部 footer 显示 /api/health 轮询结果 + 本地时间。
 *
 * 角标:用 SWR 异步拉 /api/admin/sidebar-counts (60s cache),
 * 不阻塞 layout 出第一屏。
 */

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";

interface NavItem {
  id: string;
  label: string;
  href?: string;
  icon: React.ReactNode;
  badge?: string | number;
  p5?: boolean;
  permission?: string; // RBAC: 缺权限时该项不渲染
}
interface NavGroup {
  group: string;
  items: NavItem[];
}

const Ico = ({ d, size = 14 }: { d: string; size?: number }) => (
  <svg
    className="icn"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    dangerouslySetInnerHTML={{ __html: d }}
  />
);

const I = {
  home:   <Ico d='<path d="m3 11 9-8 9 8"/><path d="M5 10v10h14V10"/>' />,
  users:  <Ico d='<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3 2.5-5.5 6-5.5s6 2.5 6 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14c2.5 0 5 1.5 5 4"/>' />,
  logs:   <Ico d='<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>' />,
  dict:   <Ico d='<path d="M4 4.5h11a3 3 0 0 1 3 3v13"/><path d="M4 19.5h14"/><path d="M4 4.5v15a2 2 0 0 0 2 2h12"/>' />,
  llm:    <Ico d='<path d="M12 3v3"/><path d="M12 18v3"/><path d="M5.6 5.6 7.7 7.7"/><path d="m16.3 16.3 2.1 2.1"/><path d="M3 12h3"/><path d="M18 12h3"/><circle cx="12" cy="12" r="4"/>' />,
  sample: <Ico d='<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 14h6M9 17h4"/>' />,
  detect: <Ico d='<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.5-4.5"/><path d="M11 8v3l2 2"/>' />,
  snap:   <Ico d='<path d="M5 7h3l1.5-2h5L16 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><circle cx="12" cy="13" r="3.5"/>' />,
  usage:  <Ico d='<path d="M3 17V8m4 9V5m4 12v-7m4 7V8m4 9v-4"/>' />,
  overview: <Ico d='<rect x="2" y="3" width="8" height="8" rx="1.5"/><rect x="14" y="3" width="8" height="8" rx="1.5"/><rect x="2" y="14" width="8" height="8" rx="1.5"/><path d="M14 18h8M18 14v8"/>' />,
  maint:  <Ico d='<path d="m14.7 6.3 3 3-9.4 9.4H5.3v-3z"/><path d="m12.5 8.5 3 3"/>' />,
  cases:  <Ico d='<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 11h18"/>' />,
  std:    <Ico d='<path d="M4 4h6v6H4z"/><path d="M14 4h6v6h-6z"/><path d="M4 14h6v6H4z"/><path d="M14 14h6v6h-6z"/>' />,
  shield: <Ico d='<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>' />,
};

function formatCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

interface AdminSidebarProps {
  /** 当前用户的 permission 列表 (从 SSR session 注入). 空数组等于无权限 → 啥都不显示. */
  permissions: string[];
  /** 当前用户的 role. admin role 兜底视为有所有权限 (避免 legacy session 空 perms 显示空 sidebar). */
  role?: string;
}

export function AdminSidebar({ permissions, role }: AdminSidebarProps) {
  const pathname = usePathname() ?? "";
  const { data } = useSWR<{ users: number; runs: number; casesDraft: number }>(
    "/api/admin/sidebar-counts",
    swrFetcher,
    { revalidateOnFocus: false, dedupingInterval: 60_000 },
  );
  const loaded = data != null;
  const counts = data ?? { users: 0, runs: 0, casesDraft: 0 };
  const isAdmin = role === "admin";
  const has = React.useCallback(
    (perm?: string) => isAdmin || !perm || permissions.includes(perm),
    [permissions, isAdmin],
  );
  const NAV: NavGroup[] = [
    {
      group: "概览",
      items: [
        { id: "dash", label: "概览首页", href: "/admin", icon: I.home },
        { id: "overview", label: "业务总览", href: "/admin/overview", icon: I.overview, permission: "module:overview" },
      ],
    },
    {
      group: "知识库",
      items: [
        {
          id: "cases",
          label: "项目案例库",
          href: "/admin/cases",
          icon: I.cases,
          badge: loaded ? (counts.casesDraft > 0 ? counts.casesDraft : undefined) : undefined,
          permission: "module:cases",
        },
        { id: "std", label: "标准系统", href: "/admin/standard-modules", icon: I.std, permission: "module:standards" },
        { id: "conversions", label: "需求转换", href: "/admin/conversions", icon: I.dict, permission: "module:conversions" },
      ],
    },
    {
      group: "运营",
      items: [
        { id: "users", label: "用户管理", href: "/admin/users", icon: I.users, badge: loaded ? counts.users : undefined, permission: "module:users" },
        { id: "role-reference", label: "角色权限对照", href: "/admin/role-reference", icon: I.shield, permission: "module:users" },
        { id: "roster", label: "员工花名册", href: "/admin/roster", icon: I.users, permission: "module:roster" },
        { id: "logs", label: "运行日志", href: "/admin/runlogs", icon: I.logs, badge: loaded ? formatCount(counts.runs) : undefined, permission: "module:runlogs" },
      ],
    },
    {
      group: "调优",
      items: [
        { id: "llm", label: "AI 配置", href: "/admin/llm", icon: I.llm, permission: "module:llm" },
        { id: "samples", label: "样本与回归", href: "/admin/samples", icon: I.sample, permission: "module:samples" },
      ],
    },
    {
      group: "运维",
      items: [
        { id: "snap", label: "配置快照", href: "/admin/snapshots", icon: I.snap, permission: "module:snapshots" },
        { id: "usage", label: "用量与账单", href: "/admin/usage", icon: I.usage, permission: "module:usage" },
        { id: "maint", label: "数据清理与维护", href: "/admin/maintenance", icon: I.maint, permission: "module:maintenance" },
        { id: "settings", label: "系统设置", href: "/admin/settings", icon: I.detect, permission: "module:settings" },
      ],
    },
  ];

  function isActive(href?: string): boolean {
    if (!href) return false;
    if (href === "/admin") return pathname === "/admin";
    return pathname === href || pathname.startsWith(href + "/");
  }

  // 按权限过滤 NAV (空 group 也整组隐藏)
  const filteredNav = NAV.map((grp) => ({
    ...grp,
    items: grp.items.filter((it) => has(it.permission)),
  })).filter((grp) => grp.items.length > 0);

  return (
    <aside className="sb" style={{
      background: "oklch(0.975 0.012 75 / 0.85)",
      backdropFilter: "blur(12px)",
      WebkitBackdropFilter: "blur(12px)",
    }}>
      {filteredNav.map((grp) => (
        <div className="sb-section" key={grp.group}>
          <div className="sb-label" style={{
            fontFamily: "var(--font-mono)",
            fontSize: 10,
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            color: "var(--ink-4)",
            fontWeight: 600,
            padding: "0 10px 6px",
          }}>{grp.group}</div>
          {grp.items.map((it) => {
            const active = isActive(it.href);
            const klass = `sb-item ${active ? "active" : ""} ${it.p5 ? "muted" : ""}`;
            const inner = (
              <>
                <span className="icn" style={{ color: active ? "var(--terra)" : undefined }}>{it.icon}</span>
                <span style={{ fontFamily: "var(--font-sans)", fontSize: 13 }}>{it.label}</span>
                {it.p5 ? (
                  <span className="p5">P5</span>
                ) : it.badge != null ? (
                  <span className="num tnum" style={{
                    background: "var(--terra-soft)",
                    color: "var(--terra)",
                    border: "1px solid var(--accent-line)",
                    fontFamily: "var(--font-mono)",
                    fontSize: 10.5,
                    borderRadius: 4,
                    padding: "0 5px",
                    marginLeft: "auto",
                  }}>{it.badge}</span>
                ) : null}
              </>
            );
            const activeStyle = active ? {
              background: "var(--terra-soft)",
              color: "var(--ink)",
            } : {};
            const activeBeforeStyle = active ? {
              content: '""',
              position: "absolute" as const,
              left: -8,
              top: 6,
              bottom: 6,
              width: 2,
              background: "var(--terra)",
              borderRadius: 2,
            } : {};
            void activeBeforeStyle;
            return it.p5 || !it.href ? (
              <div key={it.id} className={klass} style={activeStyle}>
                {inner}
              </div>
            ) : (
              <Link key={it.id} href={it.href} className={klass} style={activeStyle}>
                {inner}
              </Link>
            );
          })}
        </div>
      ))}
      <SystemStatus />
    </aside>
  );
}

function SystemStatus() {
  const [time, setTime] = React.useState<string>("--:--");
  const [label, setLabel] = React.useState("检测中…");
  const [dotColor, setDotColor] = React.useState("var(--ink-4)");

  React.useEffect(() => {
    const fmt = () => {
      const d = new Date();
      const hh = String(d.getHours()).padStart(2, "0");
      const mm = String(d.getMinutes()).padStart(2, "0");
      setTime(`${hh}:${mm}`);
    };
    fmt();
    const t = setInterval(fmt, 30_000);
    return () => clearInterval(t);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        const data = (await res.json()) as {
          ok?: boolean;
          db?: string;
          queue?: { active?: number; pending?: number } | null;
        };
        if (cancelled) return;
        if (data.db !== "ok") {
          setLabel("数据库离线");
          setDotColor("var(--high)");
          return;
        }
        const busy =
          data.queue != null &&
          ((data.queue.active ?? 0) > 0 || (data.queue.pending ?? 0) > 0);
        if (busy) {
          setLabel("检测中");
          setDotColor("var(--warn)");
          return;
        }
        if (data.ok) {
          setLabel("服务正常");
          setDotColor("var(--ok)");
          return;
        }
        setLabel("服务异常");
        setDotColor("var(--high)");
      } catch {
        if (!cancelled) {
          setLabel("服务异常");
          setDotColor("var(--high)");
        }
      }
    };
    void poll();
    const t = setInterval(poll, 60_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, []);

  return (
    <div className="sb-foot" style={{ flexDirection: "column", alignItems: "flex-start", gap: 4 }}>
      <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span className="dot" style={{ background: dotColor }} />
        <span>{label} · {time}</span>
      </span>
      <Link
        href="/about"
        style={{
          fontFamily: "var(--font-mono)",
          fontSize: 10,
          color: "var(--ink-4)",
          textDecoration: "none",
          letterSpacing: "0.04em",
        }}
      >
        Jamison⚡CodeNinja · v0.1.0
      </Link>
    </div>
  );
}
