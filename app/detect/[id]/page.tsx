/**
 * 报告页 /detect/[id] —— P4 W4(server shell)
 *
 * 职责:
 *  1. session 校验(middleware 已守卫)
 *  2. 拉 DetectionRun(包含 file 关联)
 *  3. 权限:owner 或 admin,否则 404(不暴露 run 存在性)
 *  4. status 分发:
 *     - completed → ReportView(client,完整三栏 + scroll spy + issues)
 *     - queued/running → ProgressView(client,2s 轮询 + auto refresh)
 *     - failed → 简单错误页(server inline,error_message + 回首页)
 *  5. 顶部统一渲染 TopNav(业务端共用)
 */

import { notFound } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { Button } from "@/components/ui";
import { TopNav } from "@/components/business/TopNav";
import { ReportView } from "./ReportView";
import { ProgressView } from "./ProgressView";
import type { DetectionReport } from "@/lib/domain/types";

interface ReportPageProps {
  params: { id: string };
}

export const metadata = {
  title: "检测报告 · doc-scorer",
};

export default async function ReportPage({ params }: ReportPageProps) {
  const session = await auth();
  if (!session?.user?.id) notFound(); // middleware 兜底

  const run = await db.detectionRun.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      user_id: true,
      status: true,
      detection_report: true,
      error_message: true,
      completed_at: true,
      file: { select: { filename: true, uploaded_at: true } },
    },
  });

  // 不存在 → 404(不区分"真不存在"和"不属于你")
  if (!run) notFound();

  // 权限:owner 或 admin
  const isOwner = run.user_id === session.user.id;
  const isAdmin = session.user.role === "admin";
  if (!isOwner && !isAdmin) notFound();

  return (
    <>
      <TopNav
        userName={session.user.name}
        userEmail={session.user.email ?? ""}
        userRole={session.user.role}
      />
      {(() => {
        if (run.status === "queued" || run.status === "running") {
          return <ProgressView runId={run.id} initialStatus={run.status} />;
        }
        if (run.status === "failed") {
          return <FailedView runId={run.id} errorMessage={run.error_message ?? "未知错误"} />;
        }
        // completed
        const report = run.detection_report as unknown as DetectionReport | null;
        if (!report) {
          // schema 一致性问题:status=completed 但 report null。防御性兜底
          return <FailedView runId={run.id} errorMessage="报告数据缺失,请联系管理员" />;
        }
        return (
          <ReportView
            runId={run.id}
            report={report}
            completedAt={(run.completed_at ?? run.file.uploaded_at).toISOString()}
          />
        );
      })()}
    </>
  );
}

function FailedView({ runId, errorMessage }: { runId: string; errorMessage: string }) {
  return (
    <main className="max-w-[1440px] mx-auto px-8 py-24">
      <div className="max-w-md mx-auto border border-bad/30 rounded-xl bg-bad/5 px-8 py-16 text-center">
        <div className="w-12 h-12 mx-auto rounded-full bg-bad/15 flex items-center justify-center text-bad text-2xl font-bold">
          !
        </div>
        <h1 className="mt-4 text-lg font-semibold tracking-tight text-bad">检测失败</h1>
        <p className="mt-1.5 text-xs text-ink-mute font-mono" data-tabular>
          {runId}
        </p>
        <p className="mt-4 text-sm text-ink-soft max-w-md mx-auto">{errorMessage}</p>
        <div className="mt-6 flex gap-3 justify-center">
          <Link href="/">
            <Button variant="secondary" size="md">
              回首页
            </Button>
          </Link>
        </div>
      </div>
    </main>
  );
}
