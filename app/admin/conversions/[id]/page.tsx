/**
 * /admin/conversions/[id] —— 单条转换详情 (Server Component)
 *
 * 渲染:
 *   - 顶栏: 项目名 + 文件名 + 状态 + 关联 run 链接
 *   - 主体: BreakdownView 渲染 output (失败/进行中分支单独提示)
 *
 * 复用 BreakdownView 组件 (走 generateRequest mode), 跟 cases 详情页同款 UI。
 * 失败时给"重新生成"入口 (在 BreakdownView 里).
 */

import { notFound } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/platform/auth";
import { hasPermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { BreakdownView } from "@/components/admin/BreakdownView";
import type { RequirementsBreakdown } from "@/lib/domain/requirementsBreakdown";
import type { Session } from "next-auth";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function ConversionDetailPage({ params }: PageProps) {
  const session = (await auth()) as Session | null;
  if (!hasPermission(session, "module:conversions")) notFound();
  const { id } = await params;

  const conv = await db.requirementConversion.findUnique({
    where: { id },
    select: {
      id: true,
      run_id: true,
      status: true,
      output: true,
      error_message: true,
      created_at: true,
      completed_at: true,
      user: { select: { name: true, email: true } },
      run: {
        select: {
          id: true,
          project_name: true,
          total_issues: true,
          file: { select: { filename: true } },
        },
      },
    },
  });
  if (!conv) notFound();

  const elapsed =
    conv.completed_at && conv.created_at
      ? Math.round((conv.completed_at.getTime() - conv.created_at.getTime()) / 1000)
      : null;

  return (
    <div className="page">
      {/* breadcrumb */}
      <div className="at-eyebrow" style={{ marginBottom: 10 }}>
        <span className="at-eyebrow-rule" />
        <Link
          href="/admin/conversions"
          style={{
            color: "var(--terra)",
            textDecoration: "none",
            fontFamily: "var(--font-mono)",
            fontSize: 11,
          }}
        >
          需求转换
        </Link>
        <span style={{ color: "var(--ink-4)" }}>/</span>
        <span
          className="tnum"
          style={{ color: "var(--ink-2)", fontFamily: "var(--font-mono)", fontSize: 11 }}
        >
          {conv.id.slice(0, 12)}
        </span>
      </div>

      {/* header */}
      <header style={{ marginBottom: 18 }}>
        <h1
          style={{
            margin: "0 0 6px",
            fontFamily: "var(--font-display)",
            fontSize: 24,
            lineHeight: 1.25,
          }}
        >
          {conv.run?.project_name ?? "(未识别项目)"}
        </h1>
        <div
          className="mono"
          style={{
            fontSize: 12,
            color: "var(--ink-3)",
            display: "flex",
            flexWrap: "wrap",
            gap: "4px 14px",
          }}
        >
          <span>{conv.run?.file?.filename ?? "(文件已删除)"}</span>
          {conv.run?.id && (
            <Link
              href={`/admin/runlogs/${conv.run.id}`}
              style={{ color: "var(--terra)", textDecoration: "none" }}
            >
              ← 关联检测记录
            </Link>
          )}
          <span>触发人 {conv.user?.name ?? "-"}</span>
          <span>创建 {fmt(conv.created_at)}</span>
          {elapsed != null && <span>耗时 {elapsed}s</span>}
        </div>
      </header>

      {/* status-specific body */}
      {conv.status === "pending" && (
        <div
          className="banner info"
          style={{
            padding: "16px 18px",
            border: "1px solid var(--line)",
            background: "var(--panel-2)",
            borderRadius: "var(--r-md)",
            fontSize: 13,
            color: "var(--ink-2)",
          }}
        >
          🔄 转换正在进行 — 请刷新页面查看结果 (LLM 通常需要 60-120 秒)。
        </div>
      )}

      {conv.status === "failed" && (
        <div
          className="banner warn"
          style={{
            marginBottom: 14,
            padding: "12px 16px",
            background: "var(--terra-soft)",
            border: "1px solid oklch(0.85 0.08 35)",
            borderRadius: "var(--r-md)",
            color: "var(--terra)",
            fontSize: 13,
          }}
        >
          ✕ 转换失败:<span className="mono">{conv.error_message ?? "未知错误"}</span>
          <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--ink-2)" }}>
            可以点下方的 [🔄 重新生成] 按钮重试。
          </p>
        </div>
      )}

      {/* BreakdownView 渲染 — 复用已有组件, 走 generateRequest 模式 */}
      <BreakdownView
        generateRequest={{
          url: "/api/admin/conversions",
          method: "POST",
          body: { runId: conv.run_id },
        }}
        initial={(conv.output as unknown as RequirementsBreakdown | null) ?? null}
        generatedAt={conv.completed_at?.toISOString() ?? null}
        generatedBy={conv.user?.name ?? null}
      />
    </div>
  );
}

function fmt(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
