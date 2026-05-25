/**
 * /admin/runlogs/[id] —— P-4 单次检测详情 (Server Component, P4 Phase 2)
 *
 * 设计基线:Claude design handoff 的 P-4。
 * 顶部面包屑 + run-meta(file/user/size)+ 6-metric row(总耗时/issues/H/M/L/LLM)
 * 双栏:左 = global_warnings + requirement_groups + issue cards;右 = LLM trace 列表。
 *
 * 数据来源:
 *   - DetectionRun + 关联 user / file
 *   - DetectionReport JSON(detection_report 字段)
 *   - LLMCallTrace 列表(按 called_at asc)
 */

import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/platform/db";
import { auth } from "@/lib/platform/auth";
import { hasPermission } from "@/lib/platform/permissions";
import type { Session } from "next-auth";
import type { DetectionReport, Issue } from "@/lib/domain/types";
import { RunDetailGroups } from "@/components/admin/RunDetailGroups";
import { RunDetailTraces } from "@/components/admin/RunDetailTraces";
import { RunActions } from "@/components/admin/RunActions";
import { HolisticReviewView } from "@/app/detect/[id]/HolisticReviewView";
import type { HolisticReviewReport } from "@/lib/domain/detectors/d0_holisticReview";

// 单 run 数据基本不变 (除非 status=running),60s cache
export const revalidate = 60;

interface PageProps { params: Promise<{ id: string }> }

export default async function RunDetailPage({ params }: PageProps) {
  const { id } = await params;

  // 双重权限校验(layout/middleware 已守,这里防御)
  const session = (await auth()) as Session | null;
  if (!hasPermission(session, "module:runlogs")) notFound();

  const run = await db.detectionRun.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
      file: { select: { id: true, filename: true, size: true } },
    },
  });
  if (!run) notFound();

  // trace 列表 take=200。RunDetailTraces 直接渲染 user_prompt/response,需拉 body 字段。
  const TRACE_TAKE = 200;
  const [traces, traceTotal] = await Promise.all([
    db.lLMCallTrace.findMany({
      where: { run_id: id },
      orderBy: { called_at: "asc" },
      take: TRACE_TAKE,
    }),
    db.lLMCallTrace.count({ where: { run_id: id } }),
  ]);

  const report = (run.detection_report as DetectionReport | null) ?? null;
  const elapsedMs = run.completed_at && run.started_at
    ? run.completed_at.getTime() - run.started_at.getTime()
    : null;

  const metrics = [
    {
      lbl: "总耗时",
      v: elapsedMs == null ? "—" : (elapsedMs / 1000).toFixed(1),
      small: elapsedMs == null ? null : "s",
      sub: run.status === "running" ? "进行中" : run.status === "queued" ? "排队中" : null,
    },
    {
      lbl: "检出问题",
      v: String(run.total_issues ?? 0),
      small: null,
      sub: report ? `${report.requirement_groups.length} 个章节组` : null,
    },
    { lbl: "高", v: String(run.high_count ?? 0), small: null, sub: "需重点复核" },
    { lbl: "中", v: String(run.mid_count ?? 0), small: null, sub: "建议修改" },
    { lbl: "低", v: String(run.low_count ?? 0), small: null, sub: "可忽略" },
    {
      lbl: "AI 调用",
      v: String(run.llm_calls ?? 0),
      small: null,
      sub: `${formatTokensK(run.total_tokens_input)} 输入 / ${formatTokensK(run.total_tokens_output)} 输出`,
    },
  ];

  return (
    <div className="page">
      {/* breadcrumb */}
      <div className="at-eyebrow" style={{ marginBottom: 10 }}>
        <span className="at-eyebrow-rule" />
        <Link href="/admin/runlogs" style={{ color: "var(--terra)", textDecoration: "none", fontFamily: "var(--font-mono)", fontSize: 11 }}>运行日志</Link>
        <span style={{ color: "var(--ink-4)" }}>/</span>
        <span className="tnum" style={{ color: "var(--ink-2)", fontFamily: "var(--font-mono)", fontSize: 11 }}>检测 {run.id.slice(0, 12)}</span>
      </div>

      {/* meta + actions */}
      <div className="page-head" style={{ alignItems: "flex-start" }}>
        <div className="run-meta">
          <div>
            <div className="file-line" style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
              <div className="ic" style={{ fontFamily: "var(--font-mono)", fontSize: 9, padding: "3px 5px", background: "var(--paper-3)", borderRadius: "var(--r-sm)", color: "var(--ink-2)", border: "1px solid var(--line)" }}>DOC</div>
              <span style={{ fontFamily: "var(--font-display)", fontSize: 20, lineHeight: 1.2 }}>{run.file?.filename ?? "(文件已删除)"}</span>
              <StatusBadge s={run.status} />
            </div>
            <div className="meta-line" style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, color: "var(--ink-3)", display: "flex", flexWrap: "wrap", gap: "4px 14px" }}>
              <span>
                <Link href={`/admin/users/${run.user.id}`} style={{ color: "var(--ink-2)", textDecoration: "none" }}>
                  <b style={{ color: "var(--ink)", fontWeight: 600 }}>{run.user.name}</b>
                </Link>
                {" "}· {run.user.email}
              </span>
              {run.file?.size && <span>{formatSize(run.file.size)}</span>}
              <span>开始 {fmtFull(run.started_at)}</span>
              {run.completed_at && <span>完成 {fmtFull(run.completed_at)}</span>}
            </div>
          </div>
        </div>
        <div className="flex gap8" style={{ flexWrap: "wrap", justifyContent: "flex-end" }}>
          <RunActions
            runId={run.id}
            totalIssues={run.total_issues ?? null}
            isCompleted={run.status === "completed"}
            canConvert={hasPermission(session, "module:conversions")}
          />
        </div>
      </div>

      {/* 6 metric row */}
      <div className="metrics-row" style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 10, marginBottom: 16 }}>
        {metrics.map((m, i) => (
          <div className="metric at-card" key={i} style={{ padding: "14px 16px", textAlign: "center" }}>
            <div className="lbl" style={{ fontFamily: "var(--font-mono)", fontSize: 10, letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--ink-3)", marginBottom: 6 }}>{m.lbl}</div>
            <div className="v" style={{ fontFamily: "var(--font-display)", fontSize: 32, lineHeight: 1, color: i === 2 ? "var(--terra)" : "var(--ink)" }}>
              {m.v}{m.small && <small style={{ fontSize: 14, color: "var(--ink-3)", marginLeft: 2 }}>{m.small}</small>}
            </div>
            {m.sub && <div className="sub" style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, color: "var(--ink-3)", marginTop: 4 }}>{m.sub}</div>}
          </div>
        ))}
      </div>

      {run.error_message && (
        <div className="banner warn" style={{ marginBottom: 14, background: "var(--terra-soft)", border: "1px solid oklch(0.85 0.08 35)", borderRadius: "var(--r-md)", padding: "10px 16px", display: "flex", gap: 10, alignItems: "flex-start" }}>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, letterSpacing: "0.18em", color: "var(--terra)", fontWeight: 700, whiteSpace: "nowrap", paddingTop: 2 }}>失败原因</span>
          <span className="mono" style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--terra)" }}>{run.error_message}</span>
        </div>
      )}

      {/* P5 Phase A: D0 综述 (只读,管理员视角) */}
      {run.holistic_report ? (
        <details
          style={{
            marginBottom: 14,
            border: "1px solid var(--line)",
            borderRadius: "var(--r-md)",
            padding: 0,
            overflow: "hidden",
            background: "var(--panel)",
          }}
        >
          <summary
            style={{
              padding: "10px 14px",
              cursor: "pointer",
              fontSize: 12.5,
              fontWeight: 500,
              color: "var(--ink)",
              background: "var(--panel-2)",
              borderBottom: "1px solid var(--line)",
              userSelect: "none",
            }}
          >
            📝 D0 全文综述报告 ({((run.holistic_report as unknown as { themes?: unknown[] }).themes?.length ?? 0)} 个主题) — 点击展开
          </summary>
          <div style={{ padding: "12px 16px" }}>
            <HolisticReviewView
              report={run.holistic_report as unknown as HolisticReviewReport}
            />
          </div>
        </details>
      ) : null}

      {/* 2-col body */}
      <div className="detail-grid">
        <div>
          <RunDetailGroups
            warnings={(report?.global_warnings ?? []) as Issue[]}
            groups={report?.requirement_groups ?? []}
          />
        </div>
        <div>
          <RunDetailTraces
            traces={traces.map((t) => ({
              id: t.id,
              stage: t.stage,
              seq: t.seq,
              tokens_input: t.tokens_input,
              tokens_output: t.tokens_output,
              elapsed_ms: t.elapsed_ms,
              error: t.error,
              called_at: t.called_at.toISOString(),
              system_prompt: t.system_prompt,
              user_prompt: t.user_prompt,
              response: t.response,
            }))}
            totalTraces={traceTotal}
          />
        </div>
      </div>
    </div>
  );
}

/* ---- helpers ---- */
function formatTokensK(n: number | null): string {
  if (!n) return "0";
  if (n < 1000) return String(n);
  return `${(n / 1000).toFixed(1)}k`;
}
function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}
function fmtFull(d: Date | null): string {
  if (!d) return "—";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

const STATUS_LBL: Record<string, string> = {
  completed: "已完成",
  running: "进行中",
  queued: "排队中",
  failed: "失败",
};
function StatusBadge({ s }: { s: string }) {
  const cls = s === "completed" ? "ok" : s === "running" ? "run" : s === "queued" ? "queue" : "fail";
  const atCls = s === "completed" ? "at-tag-ok" : s === "failed" ? "at-tag-fail" : "at-tag-q";
  return (
    <span className={`badge ${cls} at-tag ${atCls}`}>
      <span className="d" />
      {STATUS_LBL[s] ?? s}
    </span>
  );
}
