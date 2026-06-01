/**
 * /admin/users/[id] —— 用户详情子页 (P4 Phase 2 · C)
 *
 * 用户在 P-2 列表行点姓名进入。展示该用户的:
 *   1. 元信息卡:头像 + 姓名/email/role/quota/创建/最近登录,行内可编辑
 *   2. 30 天 4 KPI:总 run / 完成率 / 总 token / 平均耗时
 *   3. 最近 20 run 列表:用 RunLogsTable 风格 mini 版,行点击跳 P-4
 *   4. 上传文件列表:UploadedFile by user_id desc(最近 10 个)
 *
 * 设计语汇:复用 admin.css 的 metrics-row / table / kpi token,
 * 不引入新组件类名。
 */

import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/platform/db";
import { auth } from "@/lib/platform/auth";
import { hasPermission } from "@/lib/platform/permissions";
import type { Session } from "next-auth";
import { UserDetailHeader } from "@/components/admin/UserDetailHeader";
import {
  UserDetailKpiGrid,
  UserDetailRecentRunsTable,
  UserDetailScoreTrend,
  UserDetailUploadedFilesPanel,
} from "./UserDetailPageParts";
import {
  buildUserDetailKpis,
  buildUserScoreTrend,
} from "./userDetailPageModel";

// 详情数据相对静态, 30s cache 足以;router.refresh() 在编辑后强制刷新
export const revalidate = 30;

const SINCE_30D_MS = 30 * 86_400_000;

interface PageProps { params: Promise<{ id: string }> }

export default async function UserDetailPage({ params }: PageProps) {
  const { id } = await params;

  const session = (await auth()) as Session | null;
  if (!session?.user || !hasPermission(session, "module:users")) notFound();
  const currentUserId = session.user.id ?? "";

  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true, email: true, phone: true, name: true, role: true,
      is_active: true, daily_quota: true, last_login_at: true, created_at: true,
    },
  });
  if (!user) notFound();

  const since = new Date(Date.now() - SINCE_30D_MS);

  const [runs30d, completedRuns, recentRuns, files, recentScores] = await Promise.all([
    db.detectionRun.count({ where: { user_id: id, started_at: { gte: since } } }),
    db.detectionRun.findMany({
      where: { user_id: id, status: "completed", started_at: { gte: since }, completed_at: { not: null } },
      select: {
        started_at: true,
        completed_at: true,
        total_tokens_input: true,
        total_tokens_output: true,
      },
    }),
    db.detectionRun.findMany({
      where: { user_id: id },
      orderBy: { started_at: "desc" },
      take: 20,
      // R3: 显式 select 排除 detection_report / extracted_text / holistic_report /
      // verification_report 这 4 个大列，避免单页 ~10 MB 传输
      select: {
        id: true,
        status: true,
        started_at: true,
        completed_at: true,
        total_issues: true,
        high_count: true,
        mid_count: true,
        low_count: true,
        score: true,
        grade: true,
        file: { select: { id: true, filename: true } },
      },
    }),
    db.uploadedFile.findMany({
      where: { user_id: id },
      orderBy: { uploaded_at: "desc" },
      take: 10,
    }),
    db.detectionRun.findMany({
      where: { user_id: id, status: "completed", score: { not: null } },
      select: { score: true, grade: true, completed_at: true, file: { select: { filename: true } } },
      orderBy: { completed_at: "desc" },
      take: 10,
    }),
  ]);

  // 得分趋势：倒序取回后再反转，变成从旧到新排列（左旧右新）
  const scoreTrend = buildUserScoreTrend(recentScores);
  const kpis = buildUserDetailKpis({ runs30d, completedRuns });

  return (
    <div className="page">
      {/* breadcrumb */}
      <div className="muted" style={{ fontSize: 11.5, marginBottom: 10, fontFamily: "var(--font-mono)" }}>
        <Link href="/admin/users" style={{ color: "var(--terra)" }}>用户管理</Link>
        <span style={{ margin: "0 6px", color: "var(--ink-4)" }}>/</span>
        <span style={{ color: "var(--ink-2)" }}>{user.name}</span>
      </div>

      <UserDetailHeader user={user} isMe={user.id === currentUserId} />

      <UserDetailKpiGrid kpis={kpis} />
      <UserDetailScoreTrend scoreTrend={scoreTrend} />

      {/* 2-col body:左 = 最近检测 / 右 = 上传文件 */}
      <div className="detail-grid">
        <UserDetailRecentRunsTable recentRuns={recentRuns} />
        <UserDetailUploadedFilesPanel files={files} />
      </div>
    </div>
  );
}
