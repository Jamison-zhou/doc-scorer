"use client";

/**
 * CompareView —— 两次检测版本对比视图 (业务端, #7)
 *
 * 用法: 在 /detect/[id]?compareWith=<other_run_id> 时挂载
 *
 * join key: issue.id (UUID,由 pipeline 生成,相同规则+位置的 issue 在同一份文档不同版本中
 *   不会稳定复现同一 id —— 因此降级到内容哈希:detector+scope+affected_seqs+message 拼接)
 *
 * 三类 issue:
 *   已解决 (旧有 / 新无)
 *   仍在   (两边都有)
 *   新引入 (旧无 / 新有)
 */

import * as React from "react";
import type { DetectionReport, Issue, Severity } from "@/lib/domain/types";
import type { HolisticReviewReport, ReviewItem } from "@/lib/domain/detectors/d0_holisticReview";

interface Props {
  /** 当前 run(新版) */
  currentRunId: string;
  currentFilename: string;
  currentCompletedAt: string;
  currentReport: DetectionReport;
  currentHolistic?: HolisticReviewReport | null;
  /** 对比 run(旧版) */
  compareRunId: string;
  compareFilename: string;
  compareCompletedAt: string;
  compareReport: DetectionReport;
  compareHolistic?: HolisticReviewReport | null;
  onClose: () => void;
}

/** 内容哈希 key,用于跨版本 issue 匹配 */
function issueKey(i: Issue): string {
  return [i.detector, i.scope, i.affected_seqs.slice().sort().join(","), i.message.slice(0, 80)].join("|");
}

type DiffTag = "resolved" | "unchanged" | "new";

interface TaggedIssue {
  issue: Issue;
  tag: DiffTag;
}

interface TaggedHolisticItem {
  theme: string;
  item: ReviewItem;
  tag: DiffTag;
}

function holisticItemKey(theme: string, item: ReviewItem): string {
  return [
    theme,
    item.severity ?? "low",
    item.title.slice(0, 80),
    (item.evidence ?? "").slice(0, 60),
  ].join("|");
}

function buildHolisticDiff(
  oldReport: HolisticReviewReport,
  newReport: HolisticReviewReport,
): TaggedHolisticItem[] {
  const allOld = oldReport.themes.flatMap((t) =>
    t.items.map((item) => ({ theme: t.title, item })),
  );
  const allNew = newReport.themes.flatMap((t) =>
    t.items.map((item) => ({ theme: t.title, item })),
  );
  const oldKeys = new Set(allOld.map(({ theme, item }) => holisticItemKey(theme, item)));
  const newKeys = new Set(allNew.map(({ theme, item }) => holisticItemKey(theme, item)));
  const result: TaggedHolisticItem[] = [];
  for (const row of allOld) {
    if (!newKeys.has(holisticItemKey(row.theme, row.item))) {
      result.push({ ...row, tag: "resolved" });
    }
  }
  for (const row of allNew) {
    if (oldKeys.has(holisticItemKey(row.theme, row.item))) {
      result.push({ ...row, tag: "unchanged" });
    }
  }
  for (const row of allNew) {
    if (!oldKeys.has(holisticItemKey(row.theme, row.item))) {
      result.push({ ...row, tag: "new" });
    }
  }
  return result;
}

function countHolisticItems(report?: HolisticReviewReport | null): number {
  return report?.themes.reduce((n, t) => n + t.items.length, 0) ?? 0;
}

function buildDiff(oldReport: DetectionReport, newReport: DetectionReport): TaggedIssue[] {
  const allOld = [
    ...oldReport.global_warnings,
    ...oldReport.requirement_groups.flatMap((g) => g.issues),
  ];
  const allNew = [
    ...newReport.global_warnings,
    ...newReport.requirement_groups.flatMap((g) => g.issues),
  ];

  const oldKeys = new Set(allOld.map(issueKey));
  const newKeys = new Set(allNew.map(issueKey));

  const result: TaggedIssue[] = [];

  // 已解决: 旧有 / 新无
  for (const issue of allOld) {
    if (!newKeys.has(issueKey(issue))) {
      result.push({ issue, tag: "resolved" });
    }
  }
  // 仍在: 两边都有
  for (const issue of allNew) {
    if (oldKeys.has(issueKey(issue))) {
      result.push({ issue, tag: "unchanged" });
    }
  }
  // 新引入: 旧无 / 新有
  for (const issue of allNew) {
    if (!oldKeys.has(issueKey(issue))) {
      result.push({ issue, tag: "new" });
    }
  }

  return result;
}

const TAG_CONFIG: Record<DiffTag, { label: string; color: string; bg: string; border: string }> = {
  resolved:  { label: "已解决",  color: "oklch(0.42 0.14 150)", bg: "oklch(0.97 0.04 150)", border: "oklch(0.84 0.08 150)" },
  unchanged: { label: "仍在",    color: "oklch(0.50 0.14 30)",  bg: "oklch(0.97 0.04 30)",  border: "oklch(0.86 0.08 30)" },
  new:       { label: "新引入",  color: "oklch(0.50 0.20 15)",  bg: "oklch(0.97 0.07 15)",  border: "oklch(0.85 0.12 15)" },
};

const SEV_COLOR: Record<Severity, string> = {
  high: "var(--high)",
  mid: "oklch(0.55 0.14 80)",
  low: "var(--ink-3)",
};

function fmtDate(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function SummaryCard({
  tag,
  count,
  active,
  onClick,
}: {
  tag: DiffTag;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  const cfg = TAG_CONFIG[tag];
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        flex: "1 1 0",
        minWidth: 120,
        padding: "14px 16px",
        borderRadius: "var(--r-md)",
        border: `1.5px solid ${active ? cfg.color : cfg.border}`,
        background: active ? cfg.bg : "var(--panel)",
        cursor: "pointer",
        textAlign: "left",
        transition: "border-color 0.15s",
      }}
    >
      <div style={{ fontSize: 28, fontWeight: 700, color: cfg.color, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>
        {count}
      </div>
      <div style={{ fontSize: 12, fontWeight: 500, color: cfg.color, marginTop: 4 }}>{cfg.label}</div>
    </button>
  );
}

function HolisticIssueRow({ ti }: { ti: TaggedHolisticItem }) {
  const cfg = TAG_CONFIG[ti.tag];
  const sev = ti.item.severity ?? "low";
  const [expanded, setExpanded] = React.useState(false);
  return (
    <div
      style={{
        borderLeft: `3px solid ${cfg.color}`,
        background: cfg.bg,
        borderRadius: "0 var(--r) var(--r) 0",
        marginBottom: 6,
        padding: "10px 14px",
        cursor: "pointer",
      }}
      onClick={() => setExpanded((v) => !v)}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{
          fontSize: 10, fontWeight: 600, padding: "2px 6px", borderRadius: "var(--r)",
          color: cfg.color, border: `1px solid ${cfg.border}`, background: "transparent",
          whiteSpace: "nowrap",
        }}>
          {cfg.label}
        </span>
        <span style={{
          fontSize: 10, fontWeight: 600, padding: "2px 6px", borderRadius: "var(--r)",
          color: SEV_COLOR[sev],
          border: `1px solid ${SEV_COLOR[sev]}`,
          whiteSpace: "nowrap",
        }}>
          {sev === "high" ? "高" : sev === "mid" ? "中" : "低"}
        </span>
        <span style={{ fontSize: 11.5, color: "var(--ink-3)", fontFamily: "var(--font-mono)", flexShrink: 0 }}>
          {ti.theme}
        </span>
        <span style={{ fontSize: 13, color: "var(--ink)", fontWeight: 500, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {ti.item.title}
        </span>
        <span style={{ marginLeft: "auto", color: "var(--ink-4)", fontSize: 11 }}>{expanded ? "▲" : "▼"}</span>
      </div>
      {expanded && (ti.item.evidence || ti.item.consequence || ti.item.ask) && (
        <div style={{ marginTop: 10, fontSize: 12.5, color: "var(--ink-2)" }}>
          {ti.item.evidence && <div style={{ marginBottom: 6 }}>证据：{ti.item.evidence}</div>}
          {ti.item.consequence && <div style={{ marginBottom: 6 }}>后果：{ti.item.consequence}</div>}
          {ti.item.ask && <div>需明确：{ti.item.ask}</div>}
        </div>
      )}
    </div>
  );
}

function IssueRow({ ti }: { ti: TaggedIssue }) {
  const cfg = TAG_CONFIG[ti.tag];
  const [expanded, setExpanded] = React.useState(false);
  return (
    <div
      style={{
        borderLeft: `3px solid ${cfg.color}`,
        background: cfg.bg,
        borderRadius: "0 var(--r) var(--r) 0",
        marginBottom: 6,
        padding: "10px 14px",
        cursor: "pointer",
      }}
      onClick={() => setExpanded((v) => !v)}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{
          fontSize: 10, fontWeight: 600, padding: "2px 6px", borderRadius: "var(--r)",
          color: cfg.color, border: `1px solid ${cfg.border}`, background: "transparent",
          whiteSpace: "nowrap",
        }}>
          {cfg.label}
        </span>
        <span style={{
          fontSize: 10, fontWeight: 600, padding: "2px 6px", borderRadius: "var(--r)",
          color: SEV_COLOR[ti.issue.severity],
          border: `1px solid ${SEV_COLOR[ti.issue.severity]}`,
          whiteSpace: "nowrap",
        }}>
          {ti.issue.severity === "high" ? "高" : ti.issue.severity === "mid" ? "中" : "低"}
        </span>
        <span style={{ fontSize: 11.5, color: "var(--ink-3)", fontFamily: "var(--font-mono)", flexShrink: 0 }}>
          {ti.issue.detector}
        </span>
        <span style={{ fontSize: 13, color: "var(--ink)", fontWeight: 500, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {ti.issue.message}
        </span>
        <span style={{ marginLeft: "auto", color: "var(--ink-4)", fontSize: 11 }}>{expanded ? "▲" : "▼"}</span>
      </div>
      {expanded && (
        <div style={{ marginTop: 10, fontSize: 12.5, color: "var(--ink-2)" }}>
          {ti.issue.evidence && (
            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 11, color: "var(--ink-3)", marginBottom: 3 }}>证据</div>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, background: "var(--panel-2)", padding: "6px 10px", borderRadius: "var(--r)", color: "var(--ink-2)", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                {ti.issue.evidence}
              </div>
            </div>
          )}
          {ti.issue.suggestion && (
            <div>
              <div style={{ fontSize: 11, color: "var(--ink-3)", marginBottom: 3 }}>建议</div>
              <div>{ti.issue.suggestion}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function CompareView({
  currentRunId,
  currentFilename,
  currentCompletedAt,
  currentReport,
  currentHolistic,
  compareRunId,
  compareFilename,
  compareCompletedAt,
  compareReport,
  compareHolistic,
  onClose,
}: Props) {
  const holisticMode =
    countHolisticItems(currentHolistic) > 0 || countHolisticItems(compareHolistic) > 0;

  const diff = React.useMemo(
    () => buildDiff(compareReport, currentReport),
    [compareReport, currentReport],
  );
  const holisticDiff = React.useMemo(
    () =>
      holisticMode && currentHolistic && compareHolistic
        ? buildHolisticDiff(compareHolistic, currentHolistic)
        : [],
    [holisticMode, compareHolistic, currentHolistic],
  );

  const activeDiff = holisticMode ? holisticDiff : diff;
  const resolved  = activeDiff.filter((d) => d.tag === "resolved");
  const unchanged = activeDiff.filter((d) => d.tag === "unchanged");
  const introduced = activeDiff.filter((d) => d.tag === "new");

  const [filter, setFilter] = React.useState<DiffTag | "all">("all");

  const visible = filter === "all" ? activeDiff : activeDiff.filter((d) => d.tag === filter);

  // order: 新引入 → 仍在 → 已解决
  const ordered = [...visible].sort((a, b) => {
    const order: Record<DiffTag, number> = { new: 0, unchanged: 1, resolved: 2 };
    return order[a.tag] - order[b.tag];
  });

  return (
    <div style={{ padding: "24px 0 60px" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 20 }}>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 600, letterSpacing: "-0.01em", margin: 0 }}>
            版本对比
          </h2>
          {holisticMode && (
            <p style={{ margin: "6px 0 0", fontSize: 11.5, color: "var(--ink-3)" }}>
              基于综合审稿报告 (D0) 对比，与上方综述计数一致
            </p>
          )}
          <div style={{ marginTop: 8, display: "flex", gap: 16, flexWrap: "wrap" }}>
            <div style={{ fontSize: 12, color: "var(--ink-3)" }}>
              <span style={{ color: "var(--ink-2)" }}>旧版:</span>{" "}
              <span className="mono" style={{ fontSize: 11 }}>{compareRunId.slice(0, 8)}…</span>
              {" "}· {compareFilename} · {fmtDate(compareCompletedAt)}
            </div>
            <span style={{ color: "var(--ink-4)", fontSize: 12 }}>→</span>
            <div style={{ fontSize: 12, color: "var(--ink-3)" }}>
              <span style={{ color: "var(--ink-2)" }}>新版:</span>{" "}
              <span className="mono" style={{ fontSize: 11 }}>{currentRunId.slice(0, 8)}…</span>
              {" "}· {currentFilename} · {fmtDate(currentCompletedAt)}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="btn"
          onClick={onClose}
          style={{ flexShrink: 0, marginTop: 2 }}
        >
          退出对比
        </button>
      </div>

      {/* Summary cards */}
      <div style={{ display: "flex", gap: 10, marginBottom: 20 }}>
        <SummaryCard tag="new"       count={introduced.length} active={filter === "new"}       onClick={() => setFilter(filter === "new" ? "all" : "new")} />
        <SummaryCard tag="unchanged" count={unchanged.length}  active={filter === "unchanged"} onClick={() => setFilter(filter === "unchanged" ? "all" : "unchanged")} />
        <SummaryCard tag="resolved"  count={resolved.length}   active={filter === "resolved"}  onClick={() => setFilter(filter === "resolved" ? "all" : "resolved")} />
      </div>

      {/* Filter chips */}
      <div style={{ marginBottom: 14, display: "flex", gap: 8, alignItems: "center" }}>
        <span style={{ fontSize: 12, color: "var(--ink-3)" }}>筛选:</span>
        {(["all", "new", "unchanged", "resolved"] as const).map((f) => (
          <button
            key={f}
            type="button"
            className={`chip ${filter === f ? "on" : ""}`}
            onClick={() => setFilter(f)}
          >
            {f === "all" ? `全部 ${activeDiff.length}` :
             f === "new" ? `新引入 ${introduced.length}` :
             f === "unchanged" ? `仍在 ${unchanged.length}` :
             `已解决 ${resolved.length}`}
          </button>
        ))}
      </div>

      {/* Issue list */}
      {ordered.length === 0 ? (
        <div style={{ padding: "40px 16px", textAlign: "center", color: "var(--ink-3)", fontSize: 13 }}>
          {filter === "all" ? "两版本没有检测到任何问题" : "该分类下没有问题"}
        </div>
      ) : (
        <div>
          {holisticMode
            ? (ordered as TaggedHolisticItem[]).map((ti, idx) => (
                <HolisticIssueRow key={`${ti.tag}-${ti.theme}-${ti.item.title}-${idx}`} ti={ti} />
              ))
            : (ordered as TaggedIssue[]).map((ti, idx) => (
                <IssueRow key={`${ti.tag}-${ti.issue.id}-${idx}`} ti={ti} />
              ))}
        </div>
      )}
    </div>
  );
}
