/**
 * /history —— 业务端"我的检测历史"独立页 (Server Component)
 *
 * 主页下半的 HistoryList 只显示最近 10 条;/history 显示最近 100 条
 * + 按状态 filter (在 client component 里做)。
 *
 * 数据形态跟 page.tsx loadRecentRuns 一致,复用 HistoryRun 类型 + HistoryList。
 */

import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { TopNav } from "@/components/business/TopNav";
import { HistoryList, type HistoryRun } from "../HistoryList";

export const metadata = {
  title: "我的历史 · doc-scorer",
};

export const revalidate = 10;

async function loadAllRuns(userId: string): Promise<HistoryRun[]> {
  const runs = await db.detectionRun.findMany({
    where: { user_id: userId, file: { deleted_at: null } },
    orderBy: { file: { uploaded_at: "desc" } },
    take: 100,
    select: {
      id: true,
      status: true,
      detection_report: true,
      high_count: true,
      mid_count: true,
      low_count: true,
      total_issues: true,
      file: { select: { filename: true, uploaded_at: true } },
    },
  });
  return runs.map((r): HistoryRun => {
    const reportName =
      r.detection_report &&
      typeof r.detection_report === "object" &&
      !Array.isArray(r.detection_report)
        ? (r.detection_report as Record<string, unknown>).project_name
        : null;
    const item: HistoryRun = {
      runId: r.id,
      projectName: typeof reportName === "string" ? reportName : r.file.filename,
      status: r.status,
      uploadedAt: r.file.uploaded_at.toISOString(),
    };
    if (r.status === "completed") {
      item.severity = {
        high: r.high_count ?? 0,
        mid: r.mid_count ?? 0,
        low: r.low_count ?? 0,
      };
      item.totalIssues = r.total_issues ?? 0;
    }
    return item;
  });
}

export default async function HistoryPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const runs = await loadAllRuns(session.user.id);

  // 简单的状态聚合(展示在副标题)
  const counts = runs.reduce(
    (c, r) => {
      c[r.status] = (c[r.status] ?? 0) + 1;
      return c;
    },
    {} as Record<string, number>,
  );

  return (
    <>
      <TopNav
        userName={session.user.name ?? "presales"}
        userEmail={session.user.email ?? ""}
        userRole={session.user.role ?? "presales"}
      />
      <main
        style={{
          maxWidth: 1100,
          margin: "0 auto",
          padding: "32px 24px 80px",
          background: "var(--bg)",
          minHeight: "calc(100vh - 48px)",
        }}
      >
        <div className="page-head">
          <div>
            <div className="muted" style={{ fontSize: 11.5, marginBottom: 8 }}>
              <Link href="/" style={{ color: "var(--ink-3)" }}>主页</Link>
              <span style={{ margin: "0 6px", color: "var(--ink-4)" }}>/</span>
              <span style={{ color: "var(--ink-2)" }}>我的历史</span>
            </div>
            <h1 className="page-title">我的检测历史</h1>
            <p className="page-sub">
              共 {runs.length} 次检测
              {(counts.completed ?? 0) > 0 && ` · ${counts.completed} 完成`}
              {(counts.failed ?? 0) > 0 && ` · ${counts.failed} 失败`}
              {(counts.queued ?? 0) > 0 && ` · ${counts.queued} 排队`}
              {(counts.running ?? 0) > 0 && ` · ${counts.running} 进行中`}
              {runs.length === 100 && " · 显示最近 100 条"}
            </p>
          </div>
          <div className="flex gap8">
            <Link href="/" className="btn primary">
              + 新建检测
            </Link>
          </div>
        </div>

        <HistoryList runs={runs} />

        {runs.length === 100 && (
          <div className="muted" style={{ fontSize: 11.5, marginTop: 14, textAlign: "center" }}>
            历史记录已截断到最近 100 条 · 更早记录可联系 admin 通过运行日志查看
          </div>
        )}
      </main>
    </>
  );
}
