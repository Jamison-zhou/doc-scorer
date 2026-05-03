"use client";

/**
 * AdminTopBar —— /admin 顶部 48px(Client Component)
 *
 * 三段:
 *   1. 面包屑 (从 pathname 反推)
 *   2. ⌘K 搜索按钮 (静态占位,后续接全局命令面板)
 *   3. 用户头像 + email + 退出
 */

import * as React from "react";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

const I = {
  search: (
    <svg className="icn" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  ),
};

const PATH_LABEL: Record<string, string> = {
  "": "admin",
  admin: "admin",
  users: "用户管理",
  runlogs: "运行日志",
  dictionaries: "字典维护",
  llm: "LLM 配置",
  samples: "样本与回归",
  detectors: "Detector 健康度",
  snapshots: "Snapshots",
  usage: "用量与账单",
  maintenance: "维护",
  quotas: "配额",
};

function deriveCrumbs(pathname: string): string[] {
  // /admin → ["admin"]
  // /admin/users → ["admin", "用户管理"]
  // /admin/runlogs/abc → ["admin", "运行日志", "abc"]
  const segs = pathname.split("/").filter(Boolean);
  if (segs[0] !== "admin") return ["admin"];
  if (segs.length === 1) return ["admin", "概览"];
  return segs.map((s, i) => {
    if (i === 0) return "admin";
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
      <button
        className="kbd-search"
        type="button"
        title="搜索 (⌘K)"
        onClick={() => {
          // TODO Phase 2+: 接全局 cmd palette
        }}
      >
        <span className="icn">{I.search}</span>
        <span>搜索用户、日志、文件…</span>
        <span className="k">⌘K</span>
      </button>
      <button
        className="user-chip"
        type="button"
        onClick={() => signOut({ callbackUrl: "/login" })}
        title="点击退出登录"
      >
        <span className="av">{av}</span>
        <span className="meta">
          <b>{userName}</b>
          <span>{userEmail}</span>
        </span>
      </button>
    </header>
  );
}
