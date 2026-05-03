"use client";

/**
 * RunDetailGroups —— P-4 详情页左栏:global warnings + requirement_groups + issue cards
 *
 * 设计风格按 admin.css 的 .global-warn / .req-group / .issue 三件套。
 * 每个 group 默认只展开 H/M 都 > 0 的(避免一打开就全炸)。
 * Issue 内 evidence 用 .ev (mono code-block 风),suggestion 用 .sug (cream 高亮),
 * 带"复制建议"按钮。
 */

import * as React from "react";
import type { Issue, RequirementGroup, Severity } from "@/lib/domain/types";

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
  copy: <Ico d='<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>' />,
};

const SEV_TAG: Record<Severity, string> = { high: "high", mid: "medium", low: "low" };
const SEV_KEY: Record<Severity, "h" | "m" | "l"> = { high: "h", mid: "m", low: "l" };

interface Props {
  warnings: Issue[];
  groups: RequirementGroup[];
}

export function RunDetailGroups({ warnings, groups }: Props) {
  const [openMap, setOpenMap] = React.useState<Record<number, boolean>>(() => {
    const m: Record<number, boolean> = {};
    groups.forEach((g) => {
      // 默认展开 H/M 都有的
      m[g.seq] = (g.severity_counts.high ?? 0) > 0 || (g.severity_counts.mid ?? 0) > 0;
    });
    return m;
  });
  const toggle = (seq: number) => setOpenMap((s) => ({ ...s, [seq]: !s[seq] }));

  const totalIssues = groups.reduce((acc, g) => acc + g.issues.length, 0);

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
          {totalIssues === 0 ? "本次检测未发现问题。" : "DetectionReport 未生成,请等待运行完成。"}
        </div>
      )}

      {groups.map((g) => {
        const open = openMap[g.seq] ?? false;
        return (
          <div className={`req-group ${open ? "open" : "closed"}`} key={g.seq}>
            <div className="head" onClick={() => toggle(g.seq)}>
              <span className="seq mono">{g.seq}</span>
              <h4 title={g.name}>{g.name}</h4>
              <span className="sev-mini">
                <span className={`h ${g.severity_counts.high ? "" : "zero"}`}>H {g.severity_counts.high}</span>
                <span className={`m ${g.severity_counts.mid ? "" : "zero"}`}>M {g.severity_counts.mid}</span>
                <span className={`l ${g.severity_counts.low ? "" : "zero"}`}>L {g.severity_counts.low}</span>
              </span>
              <span className="chev mono">›</span>
            </div>
            <div className="body">
              {g.issues.length > 0 ? (
                g.issues.map((iss) => <IssueCard key={iss.id} issue={iss} />)
              ) : (
                <div className="muted" style={{ fontSize: 12 }}>
                  本章节有{" "}
                  <b className="tnum">
                    {g.severity_counts.high + g.severity_counts.mid + g.severity_counts.low}
                  </b>{" "}
                  条 issue,但 detection_report 未含详情。
                </div>
              )}
            </div>
          </div>
        );
      })}
    </>
  );
}

function IssueCard({ issue }: { issue: Issue }) {
  const sevClass = SEV_KEY[issue.severity];
  const [copied, setCopied] = React.useState(false);

  function copySuggestion(): void {
    if (!issue.suggestion) return;
    void navigator.clipboard?.writeText(issue.suggestion).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    });
  }

  return (
    <div className={`issue ${sevClass}`}>
      <div className="top">
        <span className="sev-tag">{SEV_TAG[issue.severity]}</span>
        <span className="det">{issue.detector}</span>
        <span className="scope">
          {issue.scope === "cross" ? "cross-section" : "single"} · seq {issue.affected_seqs.join(", ")}
        </span>
      </div>
      <div className="msg">{issue.message}</div>
      {issue.evidence && <div className="ev">{issue.evidence}</div>}
      {issue.suggestion && (
        <div className="sug">
          <span className="lbl">建议</span>
          <div style={{ flex: 1 }}>{issue.suggestion}</div>
          <button className="copy" type="button" title={copied ? "已复制" : "复制建议"} onClick={copySuggestion}>
            {I.copy}
          </button>
        </div>
      )}
    </div>
  );
}
