/**
 * 首页 / —— 业务端主页 (P4 Phase 4 重写,统一 design.css 风格)
 *
 * Server component:
 *  - 中间件已守卫,这里 auth() 拿 session.user
 *  - 直接 db.detectionRun.findMany 拉本人最近 10 条
 *  - 渲染 TopNav + Dropzone(client) + HistoryList(server)
 *
 * 视觉:暖 cream 底,主区分两段 (上半 dropzone / 下半 历史)。
 */

import { redirect } from "next/navigation";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { checkUserDailyQuota } from "@/lib/platform/rateLimit";
import { TopNav } from "@/components/business/TopNav";
import { Dropzone } from "./Dropzone";
import { HistoryList, type HistoryRun } from "./HistoryList";

export const metadata = {
  title: "doc-scorer · 售前文档预审",
};

export const revalidate = 10;

async function loadRecentRuns(userId: string): Promise<HistoryRun[]> {
  const runs = await db.detectionRun.findMany({
    where: { user_id: userId, file: { deleted_at: null } },
    orderBy: { file: { uploaded_at: "desc" } },
    take: 10,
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

export default async function HomePage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const [runs, quota] = await Promise.all([
    loadRecentRuns(session.user.id),
    checkUserDailyQuota(session.user.id),
  ]);

  return (
    <>
      <TopNav
        userName={session.user.name ?? "presales"}
        userEmail={session.user.email ?? ""}
        userRole={session.user.role ?? "presales"}
        quota={{ used: quota.used, limit: quota.limit, remaining: Math.max(0, quota.limit - quota.used) }}
      />
      <main
        style={{
          maxWidth: 960,
          margin: "0 auto",
          padding: "32px 24px 80px",
          background: "var(--bg)",
          minHeight: "calc(100vh - 48px)",
        }}
      >
        {/* page-head 简化:不显示标题 (上传区已自我说明) */}
        <section aria-labelledby="upload-heading" style={{ marginBottom: 32 }}>
          <h1 id="upload-heading" className="sr-only">上传 docx 文件</h1>
          <Dropzone />
        </section>

        <section aria-labelledby="history-heading">
          <header
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              marginBottom: 14,
            }}
          >
            <h2
              id="history-heading"
              style={{
                fontSize: 14,
                fontWeight: 600,
                letterSpacing: "-0.005em",
                color: "var(--ink)",
                margin: 0,
              }}
            >
              最近检测
            </h2>
            <a
              href="/history"
              className="muted"
              style={{ fontSize: 11.5, color: "var(--ink-3)", textDecoration: "none" }}
            >
              查看全部 →
            </a>
          </header>
          <HistoryList runs={runs} />
        </section>
      </main>
    </>
  );
}
