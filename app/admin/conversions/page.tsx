/**
 * /admin/conversions —— 需求转换 列表页 (Server Component)
 *
 * 入口: AdminSidebar "知识库" 分组下 (跟 cases / standards 同列)
 * 数据: db.requirementConversion 全表分页, 按 created_at desc
 *
 * 列: 项目名 / 文件名 / 状态 / 触发人 / 创建时间 / 完成耗时
 * 行点击 → /admin/conversions/[id] 看详情 + 复制清单
 */

import { notFound } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/platform/auth";
import { hasPermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import type { Session } from "next-auth";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

interface PageProps {
  searchParams: Promise<{ page?: string }>;
}

export default async function ConversionsListPage({ searchParams }: PageProps) {
  const session = (await auth()) as Session | null;
  if (!hasPermission(session, "module:conversions")) notFound();

  const sp = await searchParams;
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const skip = (page - 1) * PAGE_SIZE;

  const [items, total] = await Promise.all([
    db.requirementConversion.findMany({
      orderBy: { created_at: "desc" },
      skip,
      take: PAGE_SIZE,
      select: {
        id: true,
        run_id: true,
        status: true,
        created_at: true,
        completed_at: true,
        error_message: true,
        user: { select: { id: true, name: true, email: true } },
        run: {
          select: {
            project_name: true,
            file: { select: { filename: true } },
          },
        },
      },
    }),
    db.requirementConversion.count(),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="page">
      <header className="page-head" style={{ marginBottom: 24 }}>
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 8 }}>
            <span className="at-eyebrow-rule" />
            <span>CONVERSIONS · 需求转换</span>
          </div>
          <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 28 }}>
            需求转换 <em className="italic">历史</em>
          </h1>
          <p
            className="muted"
            style={{ fontSize: 12.5, marginTop: 6, maxWidth: 640, lineHeight: 1.6 }}
          >
            从 0 问题的检测记录里, 用 AI v3.0 提示词生成 "B 级需求清单 + 研发分工建议",
            一键复制富文本粘到云效。共 {total} 条转换记录。
          </p>
        </div>
      </header>

      {items.length === 0 ? (
        <div
          style={{
            padding: "48px 24px",
            textAlign: "center",
            color: "var(--ink-3)",
            background: "var(--panel)",
            border: "1px solid var(--line)",
            borderRadius: "var(--r-md)",
          }}
        >
          <p style={{ margin: 0, fontSize: 14 }}>暂无转换记录</p>
          <p style={{ margin: "6px 0 0", fontSize: 12 }}>
            进入 <Link href="/admin/runlogs" style={{ color: "var(--terra)" }}>运行日志</Link>{" "}
            找一份 0 问题的检测记录, 点 [转换为需求清单] 按钮即可生成。
          </p>
        </div>
      ) : (
        <div className="at-card" style={{ padding: 0, overflow: "hidden" }}>
          <table className="ds-table" style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--line)" }}>
                <Th>项目 / 文件</Th>
                <Th>状态</Th>
                <Th>触发人</Th>
                <Th>创建时间</Th>
                <Th>耗时</Th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => {
                const elapsed =
                  it.completed_at && it.created_at
                    ? Math.round(
                        (it.completed_at.getTime() - it.created_at.getTime()) / 1000,
                      )
                    : null;
                return (
                  <tr
                    key={it.id}
                    style={{
                      borderBottom: "1px solid var(--line-soft, var(--line))",
                    }}
                  >
                    <Td>
                      <Link
                        href={`/admin/conversions/${it.id}`}
                        style={{ color: "var(--ink)", textDecoration: "none", fontWeight: 500 }}
                      >
                        {it.run?.project_name ?? "(未识别项目)"}
                      </Link>
                      <div
                        className="mono"
                        style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 3 }}
                      >
                        {it.run?.file?.filename ?? "(文件已删除)"}
                      </div>
                    </Td>
                    <Td>
                      <StatusBadge status={it.status} error={it.error_message} />
                    </Td>
                    <Td>
                      <div style={{ fontSize: 13 }}>{it.user?.name ?? "-"}</div>
                      <div className="mono" style={{ fontSize: 11, color: "var(--ink-3)" }}>
                        {it.user?.email ?? ""}
                      </div>
                    </Td>
                    <Td>
                      <span className="mono" style={{ fontSize: 12 }}>
                        {fmt(it.created_at)}
                      </span>
                    </Td>
                    <Td>
                      {elapsed != null ? (
                        <span className="mono tnum" style={{ fontSize: 12 }}>
                          {elapsed}s
                        </span>
                      ) : (
                        <span style={{ color: "var(--ink-3)" }}>—</span>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <nav
          aria-label="分页"
          style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 24 }}
        >
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <Link
              key={p}
              href={p === 1 ? "/admin/conversions" : `/admin/conversions?page=${p}`}
              className="btn at-btn"
              style={{
                padding: "4px 10px",
                fontSize: 12,
                background: p === page ? "var(--terra)" : undefined,
                color: p === page ? "white" : undefined,
              }}
            >
              {p}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th
      style={{
        padding: "10px 14px",
        textAlign: "left",
        fontFamily: "var(--font-mono)",
        fontSize: 10.5,
        letterSpacing: "0.12em",
        textTransform: "uppercase",
        color: "var(--ink-3)",
        fontWeight: 600,
      }}
    >
      {children}
    </th>
  );
}

function Td({ children }: { children: React.ReactNode }) {
  return (
    <td style={{ padding: "12px 14px", verticalAlign: "top", fontSize: 13 }}>{children}</td>
  );
}

function StatusBadge({ status, error }: { status: string; error: string | null }) {
  const map: Record<string, { lbl: string; bg: string; fg: string }> = {
    completed: { lbl: "✓ 已完成", bg: "var(--ok-soft, oklch(0.93 0.06 150))", fg: "var(--ok, oklch(0.45 0.12 150))" },
    pending: { lbl: "⏳ 进行中", bg: "var(--warn-soft, oklch(0.95 0.05 80))", fg: "var(--warn, oklch(0.5 0.12 80))" },
    failed: { lbl: "✕ 失败", bg: "var(--terra-soft)", fg: "var(--terra)" },
  };
  const c = map[status] ?? map.pending;
  return (
    <span
      title={error ?? undefined}
      style={{
        padding: "2px 8px",
        fontSize: 11,
        borderRadius: 999,
        background: c.bg,
        color: c.fg,
        fontFamily: "var(--font-mono)",
      }}
    >
      {c.lbl}
    </span>
  );
}

function fmt(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
