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
import type { Session } from "next-auth";
import { UserDetailHeader } from "@/components/admin/UserDetailHeader";

// 详情数据相对静态, 30s cache 足以;router.refresh() 在编辑后强制刷新
export const revalidate = 30;

const SINCE_30D_MS = 30 * 86_400_000;

interface PageProps { params: Promise<{ id: string }> }

export default async function UserDetailPage({ params }: PageProps) {
  const { id } = await params;

  const session = (await auth()) as Session | null;
  if (session?.user?.role !== "admin") notFound();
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

  const [runs30d, completedRuns, recentRuns, files] = await Promise.all([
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
      include: { file: { select: { id: true, filename: true } } },
    }),
    db.uploadedFile.findMany({
      where: { user_id: id },
      orderBy: { uploaded_at: "desc" },
      take: 10,
    }),
  ]);

  const totalTokensIn = completedRuns.reduce((s, r) => s + (r.total_tokens_input ?? 0), 0);
  const totalTokensOut = completedRuns.reduce((s, r) => s + (r.total_tokens_output ?? 0), 0);
  const elapseds = completedRuns
    .map((r) => r.completed_at!.getTime() - r.started_at!.getTime())
    .sort((a, b) => a - b);
  const avgElapsed = elapseds.length === 0 ? 0 : elapseds.reduce((s, n) => s + n, 0) / elapseds.length;
  const completedCount = completedRuns.length;
  const completionRate = runs30d > 0 ? (completedCount / runs30d) * 100 : 0;

  return (
    <div className="page">
      {/* breadcrumb */}
      <div className="muted" style={{ fontSize: 11.5, marginBottom: 10 }}>
        <Link href="/admin/users" style={{ color: "var(--ink-3)" }}>用户管理</Link>
        <span style={{ margin: "0 6px", color: "var(--ink-4)" }}>/</span>
        <span style={{ color: "var(--ink-2)" }}>{user.name}</span>
      </div>

      <UserDetailHeader user={user} isMe={user.id === currentUserId} />

      {/* 30 天 4 KPI metrics */}
      <div className="metrics-row" style={{ marginTop: 16 }}>
        <div className="metric">
          <div className="lbl">近 30 天检测</div>
          <div className="v">{runs30d}</div>
          <div className="sub">总检测次数</div>
        </div>
        <div className="metric">
          <div className="lbl">完成率</div>
          <div className="v">
            {completionRate.toFixed(1)}<small>%</small>
          </div>
          <div className="sub">{completedCount} 完成 / {runs30d - completedCount} 其他</div>
        </div>
        <div className="metric">
          <div className="lbl">输入 tokens</div>
          <div className="v">
            {(totalTokensIn / 1000).toFixed(1)}<small>k</small>
          </div>
          <div className="sub">+ {(totalTokensOut / 1000).toFixed(1)}k 输出</div>
        </div>
        <div className="metric">
          <div className="lbl">平均耗时</div>
          <div className="v">
            {(avgElapsed / 1000).toFixed(1)}<small>s</small>
          </div>
          <div className="sub">仅按完成的检测平均</div>
        </div>
      </div>

      {/* 2-col body:左 = 最近检测 / 右 = 上传文件 */}
      <div className="detail-grid">
        <div>
          <div className="section-title">最近 20 次检测</div>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th style={{ width: "16%" }}>时间</th>
                  <th style={{ width: "44%" }}>文件</th>
                  <th style={{ width: "12%" }}>状态</th>
                  <th style={{ width: "16%" }}>高 / 中 / 低</th>
                  <th style={{ width: "12%" }}>耗时</th>
                </tr>
              </thead>
              <tbody>
                {recentRuns.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", color: "var(--ink-3)", padding: "32px 8px" }}>
                      该用户还没有检测记录。
                    </td>
                  </tr>
                )}
                {recentRuns.map((r) => (
                  <tr key={r.id} style={{ cursor: "pointer" }}>
                    <td>
                      <Link href={`/admin/runlogs/${r.id}`} style={{ color: "inherit", textDecoration: "none" }}>
                        <div className="mono-cell">{fmtTime(r.started_at)}</div>
                        <div className="muted-2 mono" style={{ fontSize: 10.5 }}>{r.id.slice(0, 8)}</div>
                      </Link>
                    </td>
                    <td>
                      <Link href={`/admin/runlogs/${r.id}`} style={{ color: "inherit", textDecoration: "none" }}>
                        <div className="fname">
                          <span className="ic">DOC</span>
                          <span className="nm" title={r.file?.filename ?? ""}>
                            {r.file?.filename ?? "(文件已删除)"}
                          </span>
                        </div>
                      </Link>
                    </td>
                    <td>
                      <span className={`badge ${badgeClass(r.status)}`}>
                        <span className="d" />
                        {r.status === "completed" ? "已完成" : r.status === "running" ? "进行中" : r.status === "queued" ? "排队中" : r.status === "failed" ? "失败" : r.status}
                      </span>
                    </td>
                    <td>
                      {r.high_count == null && r.mid_count == null && r.low_count == null ? (
                        <span className="muted-2 mono">—</span>
                      ) : (
                        <span className="sev3">
                          <span className={`s h ${(r.high_count ?? 0) === 0 ? "zero" : ""}`}>{r.high_count ?? 0}</span>
                          <span className={`s m ${(r.mid_count ?? 0) === 0 ? "zero" : ""}`}>{r.mid_count ?? 0}</span>
                          <span className={`s l ${(r.low_count ?? 0) === 0 ? "zero" : ""}`}>{r.low_count ?? 0}</span>
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="numcell">
                        {r.started_at && r.completed_at
                          ? `${((r.completed_at.getTime() - r.started_at.getTime()) / 1000).toFixed(1)}s`
                          : "—"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <div className="section-title">最近上传 ({files.length})</div>
          <div className="panel">
            {files.length === 0 ? (
              <div style={{ padding: "20px 8px", textAlign: "center", color: "var(--ink-3)", fontSize: 12 }}>
                该用户尚未上传过文件。
              </div>
            ) : (
              files.map((f) => (
                <div
                  key={f.id}
                  className="fname"
                  style={{
                    padding: "8px 0",
                    borderBottom: "1px solid var(--line-soft, var(--line))",
                    maxWidth: "100%",
                  }}
                >
                  <span className="ic">DOC</span>
                  <span className="nm" title={f.filename}>
                    {f.filename}
                    <small>
                      {fmtTime(f.uploaded_at)} · {(f.size / 1024).toFixed(1)} KB
                    </small>
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="muted" style={{ fontSize: 11, marginTop: 14, lineHeight: 1.6 }}>
            · 文件按上传时间倒序排列,只显示最近 10 个。<br />
            · 文件被标记删除(可恢复)后仍计入此处。
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---- helpers ---- */
function fmtTime(d: Date | null): string {
  if (!d) return "—";
  const today = new Date();
  const isToday = d.toDateString() === today.toDateString();
  const yest = new Date(today.getTime() - 86_400_000);
  const isYest = d.toDateString() === yest.toDateString();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  if (isToday) return `今天 ${hh}:${mm}`;
  if (isYest) return `昨天 ${hh}:${mm}`;
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`;
}
function badgeClass(s: string): string {
  return s === "completed" ? "ok" : s === "running" ? "run" : s === "queued" ? "queue" : "fail";
}
