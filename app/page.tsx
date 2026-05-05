/**
 * 首页 / —— 业务端主页 (Wave 2A Atelier 化)
 *
 * Server component:
 *  - 中间件已守卫,这里 auth() 拿 session.user
 *  - 直接 db.detectionRun.findMany 拉本人最近 10 条
 *  - 渲染 TopNav + Dropzone(client) + HistoryList(server)
 *
 * 视觉:Atelier 暖米黄底 + 衬线问候语 + 玻璃卡片。
 */

import { redirect } from "next/navigation";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { checkUserDailyQuota } from "@/lib/platform/rateLimit";
import { TopNav } from "@/components/business/TopNav";
import { Sprig } from "@/components/ui/Sprig";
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

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const sp = await searchParams;
  // ?prev=<runId> — 修订版上传链路 (来自报告页"提交新版本"按钮)
  const rawPrev = typeof sp.prev === "string" ? sp.prev.trim() : "";
  let prevRunId: string | undefined;
  let prevFilename: string | undefined;
  if (rawPrev) {
    const prevRun = await db.detectionRun.findUnique({
      where: { id: rawPrev },
      select: {
        id: true,
        user_id: true,
        status: true,
        file: { select: { filename: true } },
      },
    });
    // 必须是当前用户自己的且 completed 的 run, 否则忽略 (走普通上传)
    if (prevRun && prevRun.user_id === session.user.id && prevRun.status === "completed") {
      prevRunId = prevRun.id;
      prevFilename = prevRun.file.filename;
    }
  }

  const [runs, quota, profile] = await Promise.all([
    loadRecentRuns(session.user.id),
    checkUserDailyQuota(session.user.id),
    db.user.findUnique({ where: { id: session.user.id }, select: { avatar_url: true } }),
  ]);

  const firstName = (session.user.name ?? "售前").split(/[\s·,，]/)[0];
  const isUnlimited = quota.limit >= 9999;
  const quotaRemaining = Math.max(0, quota.limit - quota.used);

  return (
    <>
      <TopNav
        userName={session.user.name ?? "presales"}
        userEmail={session.user.email ?? ""}
        userRole={session.user.role ?? "presales"}
        userAvatarUrl={profile?.avatar_url}
        quota={{ used: quota.used, limit: quota.limit, remaining: quotaRemaining }}
      />
      <main>
        <div style={{ maxWidth: 1100, margin: "0 auto", padding: "24px 32px 80px" }}>
        {/* eyebrow */}
        <div className="at-eyebrow" style={{ marginBottom: 0 }}>
          <span className="at-eyebrow-rule" />
          <span>SUBMISSIONS DESK</span>
        </div>

        {/* display heading */}
        <h1 className="at-h1" style={{ marginBottom: 28 }}>
          你好,<em className="italic">{firstName}。</em><br />
          把今天的稿子,<em className="italic">放进来。</em>
        </h1>

        {/* upload + quota grid */}
        <section
          aria-labelledby="upload-heading"
          style={{
            display: "grid",
            gridTemplateColumns: "2fr 1fr",
            gap: 16,
            marginBottom: 0,
          }}
        >
          {/* upload card */}
          <div
            className="at-card at-card-warm"
            style={{
              padding: "44px 44px",
              minHeight: 280,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: 20,
              position: "relative",
              overflow: "hidden",
            }}
          >
            <div style={{ position: "absolute", top: 22, right: 26, opacity: 0.85 }}>
              <Sprig size={20} />
            </div>
            <div>
              <div className="at-card-eyebrow">DROP &middot; .docx · ≤ 10 MB</div>
              <p
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 42,
                  lineHeight: 1.1,
                  letterSpacing: "-0.025em",
                  fontWeight: 400,
                  marginTop: 14,
                  marginBottom: 0,
                  fontVariationSettings: '"opsz" 144, "SOFT" 50',
                  color: "var(--terra)",
                  fontStyle: "italic",
                }}
              >
                慢一点。
              </p>
              <p
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 42,
                  lineHeight: 1.1,
                  letterSpacing: "-0.025em",
                  fontWeight: 400,
                  marginTop: 4,
                  marginBottom: 16,
                  fontVariationSettings: '"opsz" 144, "SOFT" 50',
                }}
              >
                让稿子先安静下来。
              </p>
              <p
                style={{
                  fontSize: 14,
                  color: "var(--ink-2)",
                  margin: 0,
                  maxWidth: 440,
                  lineHeight: 1.65,
                }}
              >
                平均 30 秒批阅完毕。原文位置 + 原文引用 + 改写建议,逐条标注。
              </p>
            </div>
            <h1 id="upload-heading" className="sr-only">上传 docx 文件</h1>
            <Dropzone prevRunId={prevRunId} prevFilename={prevFilename} />
          </div>

          {/* quota card — eyebrow + sprig 占顶, 大字垂直水平居中, 统计行贴底 */}
          <div className="at-card" style={{ display: "flex", flexDirection: "column", minHeight: 320 }}>
            {/* 顶栏:eyebrow 左 + sprig 装饰右 */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div className="at-card-eyebrow">QUOTA · 配额</div>
              <Sprig size={18} />
            </div>

            {/* 中段:flex:1 撑开, 大字 + 副标题水平垂直居中 */}
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                padding: "12px 0",
              }}
            >
              <div
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 96,
                  lineHeight: 1,
                  fontWeight: 400,
                  letterSpacing: "-0.04em",
                  color: isUnlimited ? "var(--sage)" : "var(--ink)",
                  fontStyle: "italic",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {isUnlimited ? "∞" : quotaRemaining}
              </div>
              <div style={{ fontSize: 12, color: "var(--ink-3)", letterSpacing: "0.04em", textTransform: "uppercase", fontFamily: "var(--font-mono)" }}>
                {isUnlimited ? "无上限" : `剩余 · ${session.user.role ?? "presales"} 角色`}
              </div>
            </div>

            {/* 底部:hr + 两行统计 */}
            <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "0 0 10px" }} />
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}>
              <span style={{ color: "var(--ink-3)" }}>今日已用</span>
              <span className="mono tnum"><b>{quota.used}</b></span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <span style={{ color: "var(--ink-3)" }}>上限</span>
              <span className="mono tnum">{isUnlimited ? "∞" : quota.limit}</span>
            </div>
          </div>
        </section>

        {/* deckle separator */}
        <div className="at-deckle">
          <span className="at-deckle-ico">✦</span>
        </div>

        {/* recent history */}
        <section aria-labelledby="history-heading">
          <header
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              marginBottom: 22,
            }}
          >
            <h2 id="history-heading" className="at-h2">
              <em className="italic">最近</em> 十份稿子
            </h2>
            <a
              href="/history"
              style={{
                color: "var(--terra)",
                fontFamily: "var(--font-mono)",
                fontSize: 12,
                textDecoration: "none",
                letterSpacing: "0.04em",
              }}
            >
              查看全部 →
            </a>
          </header>
          <HistoryList runs={runs} />
        </section>
        </div>
      </main>
    </>
  );
}
