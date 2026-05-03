"use client";

/**
 * ReportView —— 报告页主体(P4 W4 ★ 重磅)
 *
 * Layout:
 *   ┌─────────── TopNav (从 page.tsx 传入,这里只画下方) ──────────┐
 *   │ Header: project_name · 完成时间 · [下载 JSON]                │
 *   │ Hero:   28 / 22 / 7  (大数字 + tabular-num + 0→target 递增) │
 *   │         57 个问题 · 13 个需求 · 8 个 detector · 51 LLM       │
 *   ├─────────────────────────────────────────────────────────────┤
 *   │ ┌──────┬─────────────────────────────────┬──────────────┐  │
 *   │ │ 左   │ 中:global warnings + 需求 cards │ 右           │  │
 *   │ │240px │   issues + suggestions          │ 元信息       │  │
 *   │ │sticky│                                 │ sticky       │  │
 *   │ │需求nav│                                 │ 240px        │  │
 *   │ └──────┴─────────────────────────────────┴──────────────┘  │
 *   └─────────────────────────────────────────────────────────────┘
 *
 * 30 秒任务(brief Q1A):用户进来 → hero 数字告诉他多严重 → 左 nav 选最严重的
 * 需求 → 中区域看 issue + 复制 suggestion → 改 docx → 重新跑。
 *
 * 复用 W1:Button / Badge / useToast(IssueItem 用)
 */

import * as React from "react";
import { Button, SeverityBadge } from "@/components/ui";
import { IssueItem } from "./IssueItem";
import { useCountUp } from "./useCountUp";
import type { DetectionReport } from "@/lib/domain/types";

interface ReportViewProps {
  runId: string;
  report: DetectionReport;
  completedAt: string; // ISO
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ReportView({ runId, report, completedAt }: ReportViewProps) {
  const high = useCountUp(report.meta.severity_counts.high);
  const mid = useCountUp(report.meta.severity_counts.mid);
  const low = useCountUp(report.meta.severity_counts.low);

  /* ---------------- Scroll spy ---------------- */

  const [activeSeq, setActiveSeq] = React.useState<number | "global" | null>(null);
  const sectionRefs = React.useRef<Map<number | "global", HTMLElement>>(new Map());

  React.useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        // 选 in-view 中位置最高的
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const id = visible[0].target.getAttribute("data-section-id");
          if (id === "global") setActiveSeq("global");
          else if (id) setActiveSeq(Number(id));
        }
      },
      { rootMargin: "-80px 0px -60% 0px" }, // 顶部 64 nav + 16 padding,高亮"在中央偏上"的
    );
    sectionRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [report]);

  function setRef(id: number | "global", el: HTMLElement | null) {
    if (el) sectionRefs.current.set(id, el);
    else sectionRefs.current.delete(id);
  }

  function jumpTo(id: number | "global") {
    const el = sectionRefs.current.get(id);
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 80; // 顶部 nav offset
    window.scrollTo({ top, behavior: "smooth" });
  }

  /* ---------------- 空报告 fallback ---------------- */

  const totalIssues = report.meta.total_issues;
  if (totalIssues === 0) {
    return (
      <main className="max-w-[1440px] mx-auto px-8 py-12">
        <ReportHeader runId={runId} report={report} completedAt={completedAt} />
        <div className="mt-16 text-center py-16 border border-dashed border-rule rounded-xl bg-surface-2">
          <p className="text-3xl font-light text-ink tracking-tight">✓</p>
          <p className="mt-3 text-sm text-ink-soft">本份文档没发现明显问题</p>
        </div>
      </main>
    );
  }

  /* ---------------- Render ---------------- */

  return (
    <main className="max-w-[1440px] mx-auto px-8 pb-24">
      {/* Header + Hero */}
      <ReportHeader runId={runId} report={report} completedAt={completedAt} />

      {/* Hero 概览数字 */}
      <section
        className="mt-10 pb-10 border-b border-rule"
        aria-labelledby="overview-heading"
      >
        <h2 id="overview-heading" className="sr-only">
          严重度概览
        </h2>
        <div className="flex gap-12 items-end">
          <HeroNumber value={high} label="高" toneClass="text-bad" />
          <HeroNumber value={mid} label="中" toneClass="text-warn" />
          <HeroNumber value={low} label="低" toneClass="text-ink-mute" />
        </div>
        <p className="mt-6 text-sm text-ink-mute">
          <span className="font-mono font-medium text-ink-soft" data-tabular>
            {totalIssues}
          </span>{" "}
          个问题 ·{" "}
          <span className="font-mono font-medium text-ink-soft" data-tabular>
            {report.requirement_groups.length}
          </span>{" "}
          个需求 · 8 个 detector ·{" "}
          <span className="font-mono font-medium text-ink-soft" data-tabular>
            {report.meta.llm_calls}
          </span>{" "}
          次 LLM 调用
        </p>
      </section>

      {/* 三栏 */}
      <div className="mt-10 flex gap-8">
        {/* 左 sticky 需求 nav */}
        <aside className="hidden lg:block w-56 shrink-0">
          <nav
            className="sticky top-20"
            aria-labelledby="req-nav-heading"
          >
            <h3
              id="req-nav-heading"
              className="text-xs font-medium tracking-wide text-ink-mute uppercase mb-3"
            >
              需求清单
            </h3>
            <ul className="space-y-0.5">
              {report.global_warnings.length > 0 && (
                <li>
                  <NavItem
                    active={activeSeq === "global"}
                    label="跨需求问题"
                    onClick={() => jumpTo("global")}
                    badge={<SeverityRolledBadge issues={report.global_warnings} />}
                  />
                </li>
              )}
              {report.requirement_groups.map((g) => (
                <li key={g.seq}>
                  <NavItem
                    active={activeSeq === g.seq}
                    label={`${g.seq}. ${g.name}`}
                    onClick={() => jumpTo(g.seq)}
                    badge={<SeverityCountsBadge counts={g.severity_counts} />}
                  />
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        {/* 中 主区域 */}
        <section className="flex-1 min-w-0">
          {report.global_warnings.length > 0 && (
            <article
              ref={(el) => setRef("global", el)}
              data-section-id="global"
              className="mb-12 scroll-mt-20"
              aria-labelledby="global-warnings-heading"
            >
              <header className="mb-4">
                <h2
                  id="global-warnings-heading"
                  className="text-lg font-semibold tracking-tight text-ink"
                >
                  跨需求问题
                </h2>
                <p className="text-xs text-ink-mute mt-1">
                  影响多个需求的全局性问题(主要来自 D2 术语漂移)
                </p>
              </header>
              <div className="border border-rule rounded-lg bg-surface px-5">
                {report.global_warnings.map((issue) => (
                  <IssueItem key={issue.id} runId={runId} issue={issue} />
                ))}
              </div>
            </article>
          )}

          {report.requirement_groups.map((g) => (
            <article
              key={g.seq}
              ref={(el) => setRef(g.seq, el)}
              data-section-id={g.seq}
              className="mb-12 scroll-mt-20"
              aria-labelledby={`req-${g.seq}-heading`}
            >
              <header className="mb-4 flex items-baseline justify-between gap-4">
                <h2
                  id={`req-${g.seq}-heading`}
                  className="text-lg font-semibold tracking-tight text-ink"
                >
                  <span className="text-ink-mute font-mono mr-2" data-tabular>
                    {g.seq}.
                  </span>
                  {g.name}
                </h2>
                <SeverityCountsBadge counts={g.severity_counts} />
              </header>
              {g.issues.length === 0 ? (
                <p className="text-sm text-ink-mute py-6">本需求未发现问题</p>
              ) : (
                <div className="border border-rule rounded-lg bg-surface px-5">
                  {g.issues.map((issue) => (
                    <IssueItem key={issue.id} runId={runId} issue={issue} />
                  ))}
                </div>
              )}
            </article>
          ))}
        </section>

        {/* 右 sticky 操作栏 */}
        <aside className="hidden xl:block w-56 shrink-0">
          <div className="sticky top-20 space-y-6">
            <Button
              variant="secondary"
              size="md"
              fullWidth
              onClick={() => {
                window.location.href = `/api/detect/${runId}/download`;
              }}
            >
              下载 JSON
            </Button>
            <dl className="text-xs space-y-2.5">
              <MetaRow label="项目" value={report.project_name} />
              {report.delivery_date && <MetaRow label="交付" value={report.delivery_date} />}
              {report.client_contact && (
                <MetaRow
                  label="联系人"
                  value={`${report.client_contact.name} · ${report.client_contact.contact_info}`}
                />
              )}
              <MetaRow label="完成时间" value={formatDate(completedAt)} />
              <MetaRow label="LLM 调用" value={`${report.meta.llm_calls} 次`} mono />
              <MetaRow label="耗时" value={`${(report.meta.elapsed_ms / 1000).toFixed(1)} 秒`} mono />
            </dl>
          </div>
        </aside>
      </div>
    </main>
  );
}

/* ---------------- Sub-components ---------------- */

function ReportHeader({
  runId,
  report,
  completedAt,
}: {
  runId: string;
  report: DetectionReport;
  completedAt: string;
}) {
  return (
    <header className="pt-10 pb-4 flex items-baseline justify-between gap-6">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-ink truncate">
          {report.project_name}
        </h1>
        <p className="text-xs text-ink-mute mt-1.5 font-mono" data-tabular>
          {runId} · {formatDate(completedAt)}
        </p>
      </div>
      <Button
        variant="secondary"
        size="md"
        onClick={() => {
          window.location.href = `/api/detect/${runId}/download`;
        }}
        className="xl:hidden"
      >
        下载 JSON
      </Button>
    </header>
  );
}

function HeroNumber({ value, label, toneClass }: { value: number; label: string; toneClass: string }) {
  return (
    <div className="flex items-baseline gap-3">
      <span
        className={[
          "font-mono text-7xl font-semibold tracking-tight tabular-nums",
          toneClass,
        ].join(" ")}
        data-tabular
      >
        {value}
      </span>
      <span className={["text-base font-medium", toneClass].join(" ")}>{label}</span>
    </div>
  );
}

function NavItem({
  active,
  label,
  onClick,
  badge,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  badge?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "w-full text-left px-3 py-2 rounded-md text-sm transition-colors duration-150 ease-out-quart",
        "flex items-center justify-between gap-3",
        active
          ? "bg-surface-2 text-ink font-medium"
          : "text-ink-soft hover:bg-surface-2 hover:text-ink",
      ].join(" ")}
    >
      <span className="truncate">{label}</span>
      {badge && <span className="shrink-0">{badge}</span>}
    </button>
  );
}

function SeverityCountsBadge({
  counts,
}: {
  counts: { high: number; mid: number; low: number };
}) {
  const items = [
    { level: "high" as const, count: counts.high },
    { level: "mid" as const, count: counts.mid },
    { level: "low" as const, count: counts.low },
  ].filter((x) => x.count > 0);
  if (items.length === 0) return <span className="text-xs text-ink-mute">—</span>;
  return (
    <div className="flex items-center gap-2">
      {items.map((x) => (
        <SeverityBadge key={x.level} level={x.level} count={x.count} size="sm" />
      ))}
    </div>
  );
}

function SeverityRolledBadge({ issues }: { issues: { severity: "high" | "mid" | "low" }[] }) {
  const counts = { high: 0, mid: 0, low: 0 };
  issues.forEach((i) => counts[i.severity]++);
  return <SeverityCountsBadge counts={counts} />;
}

function MetaRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-ink-mute shrink-0">{label}</dt>
      <dd
        className={[
          "text-ink-soft text-right truncate",
          mono && "font-mono",
        ]
          .filter(Boolean)
          .join(" ")}
        data-tabular={mono ? true : undefined}
        title={value}
      >
        {value}
      </dd>
    </div>
  );
}
