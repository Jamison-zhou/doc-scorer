"use client";

/**
 * RunDetailGroups —— P-4 详情页左栏:global warnings + requirement_groups + issue cards
 *
 * 设计风格按 admin.css 的 .global-warn / .req-group / .issue 三件套。
 * 默认全部折叠 (用户主动点开关心的需求看原文)。
 *
 * 2026-05-08 重构 (Q3):
 *   旧版每个 requirement 卡片显示 H/M/L 计数 + "本章节 X 条问题"
 *   但 D2-D10 detector 砍掉后 issues 数组永远是空的 → 永远 0/0/0 误导用户。
 *   D0 issues 在 holistic_report.themes 按 6 主题分组, 跟 requirement_groups
 *   按章节分组的结构不挂钩, 没法做反向投影。
 *
 *   新版改为: 卡片头部不显示问题计数;展开后显示售前自己写的"需求描述 +
 *   背景原因 + 涉及哪些端"。AI 评审建议在另一个 D0 综述区独立展示。
 *   这样用户在一个界面就能看到"我写的什么 + AI 怎么说"。
 */

import * as React from "react";
import type { Issue, RequirementGroup } from "@/lib/domain/types";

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
  warn: <Ico d='<path d="M12 4 2 20h20z"/><path d="M12 10v4"/><circle cx="12" cy="17" r=".8" fill="currentColor"/>' />,
};

const PLATFORM_LABEL: Record<string, string> = {
  web: "Web 端",
  mobile: "移动端",
  "admin-app": "管理端 App",
  device: "设备端",
  "web-ordering": "网页点餐端",
};

interface Props {
  warnings: Issue[];
  groups: RequirementGroup[];
}

export function RunDetailGroups({ warnings, groups }: Props) {
  // 默认全部折叠 (用户主动点开关心的需求看原文)
  const [openMap, setOpenMap] = React.useState<Record<number, boolean>>({});
  const toggle = (seq: number) => setOpenMap((s) => ({ ...s, [seq]: !s[seq] }));

  return (
    <>
      {/* global warnings */}
      {warnings.length > 0 &&
        warnings.map((w, i) => (
          <div className="global-warn" key={`gw-${i}`}>
            <span className="ic">{I.warn}</span>
            <div>
              <b>跨章节 · {w.detector}</b>
              {w.message}
            </div>
          </div>
        ))}

      {groups.length === 0 && warnings.length === 0 && (
        <div
          style={{
            padding: "32px 16px",
            textAlign: "center",
            color: "var(--ink-3)",
            background: "var(--panel)",
            border: "1px solid var(--line)",
            borderRadius: "var(--r-md)",
          }}
        >
          检测报告还没生成,请等待检测完成。
        </div>
      )}

      {groups.map((g) => {
        const open = openMap[g.seq] ?? false;
        return (
          <div className={`req-group ${open ? "open" : "closed"}`} key={g.seq}>
            <div className="head" onClick={() => toggle(g.seq)}>
              <span className="seq mono">{g.seq}</span>
              <h4 title={g.name}>{g.name}</h4>
              <span className="chev mono">›</span>
            </div>
            <div className="body">
              <RequirementContent group={g} />
            </div>
          </div>
        );
      })}
    </>
  );
}

function RequirementContent({ group: g }: { group: RequirementGroup }) {
  const hasContent = !!(g.description || g.reason || (g.platforms && g.platforms.length > 0));

  if (!hasContent) {
    // 老 detection_report 没有 description / reason / platforms 字段 (legacy 数据)
    return (
      <div className="muted" style={{ fontSize: 12 }}>
        旧版检测数据未保存原始需求内容。如需查看, 请重新检测同一文档。
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* 涉及哪些端 */}
      {g.platforms && g.platforms.length > 0 && (
        <div>
          <Label>涉及端</Label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
            {g.platforms.map((p) => (
              <span
                key={p}
                style={{
                  fontSize: 11,
                  padding: "3px 10px",
                  borderRadius: 999,
                  background: "var(--paper-2)",
                  border: "1px solid var(--line)",
                  color: "var(--ink-2)",
                  fontFamily: "var(--font-mono)",
                  letterSpacing: "0.04em",
                }}
              >
                {PLATFORM_LABEL[p] ?? p}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 需求描述 */}
      {g.description && (
        <div>
          <Label>需求描述</Label>
          <div
            style={{
              marginTop: 4,
              fontSize: 13,
              lineHeight: 1.7,
              color: "var(--ink)",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {g.description}
          </div>
        </div>
      )}

      {/* 背景 / 原因 */}
      {g.reason && (
        <div>
          <Label>背景 · 原因</Label>
          <div
            style={{
              marginTop: 4,
              fontSize: 13,
              lineHeight: 1.7,
              color: "var(--ink-2)",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              fontStyle: "italic",
            }}
          >
            {g.reason}
          </div>
        </div>
      )}
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <span
      style={{
        fontFamily: "var(--font-mono)",
        fontSize: 10,
        letterSpacing: "0.16em",
        textTransform: "uppercase",
        color: "var(--ink-3)",
        fontWeight: 600,
      }}
    >
      {children}
    </span>
  );
}

