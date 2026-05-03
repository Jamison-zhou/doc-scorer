/**
 * 首页 / —— P4 W3 重写
 *
 * Server component shell:
 *  - 中间件已守卫(未登录跳 /login),这里 auth() 拿 session.user
 *  - 直接 db.detectionRun.findMany 拉本人最近 10 条历史(SSR)
 *  - 渲染 TopNav + Dropzone(client) + HistoryList(server)
 *
 * 布局(brief Q2B 平衡):
 *  - 上半 Dropzone(prominent 但不全屏,~480px 区域)
 *  - 下半 "最近检测" table
 *  - 中间适度间距(64px)
 */

import { redirect } from "next/navigation";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { TopNav } from "@/components/business/TopNav";
import { Dropzone } from "./Dropzone";
import { HistoryList, type HistoryRun } from "./HistoryList";

export const metadata = {
  title: "doc-scorer · 售前文档预审",
};

async function loadRecentRuns(userId: string): Promise<HistoryRun[]> {
  const runs = await db.detectionRun.findMany({
    where: { user_id: userId },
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
      // status=completed 时数字字段理应非 null,但 schema 类型允许 null,加 ?? 0 兜底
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
  if (!session?.user?.id) {
    // middleware 兜底:已登录到这,理论上不会走到
    redirect("/login");
  }

  const runs = await loadRecentRuns(session.user.id);

  return (
    <>
      <TopNav
        userName={session.user.name}
        userEmail={session.user.email ?? ""}
        userRole={session.user.role}
      />
      <main className="max-w-[1440px] mx-auto px-8 py-12">
        {/* 上半:Dropzone */}
        <section aria-labelledby="upload-heading">
          <h1 id="upload-heading" className="sr-only">
            上传 docx 文件
          </h1>
          <div className="max-w-3xl mx-auto">
            <Dropzone />
          </div>
        </section>

        {/* 中间分隔 */}
        <div className="h-16" />

        {/* 下半:历史 */}
        <section aria-labelledby="history-heading">
          <header className="flex items-baseline justify-between mb-4">
            <h2
              id="history-heading"
              className="text-base font-semibold tracking-tight text-ink"
            >
              最近检测
            </h2>
            <span className="text-xs text-ink-mute">显示最近 10 条</span>
          </header>
          <HistoryList runs={runs} />
        </section>
      </main>
    </>
  );
}
