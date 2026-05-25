/**
 * /history —— 业务端"我的检测历史"独立页 (Wave 2A Atelier 化)
 *
 * 主页下半的 HistoryList 只显示最近 10 条;/history 显示最近 100 条。
 * 状态统计为只读汇总,暂不支持按状态筛选(后续可接 URL + 查询)。
 */

import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { TopNav } from "@/components/business/TopNav";
import { Sprig } from "@/components/ui/Sprig";
import { HistoryList, type HistoryRun } from "../HistoryList";
import { historyRunSelect, mapRunToHistoryRun } from "@/lib/platform/historyMapper";

export const metadata = {
  title: "我的历史 · doc-scorer",
};

export const revalidate = 10;

async function loadAllRuns(userId: string): Promise<HistoryRun[]> {
  const runs = await db.detectionRun.findMany({
    where: { user_id: userId, file: { deleted_at: null } },
    orderBy: { file: { uploaded_at: "desc" } },
    take: 100,
    select: historyRunSelect,
  });
  return runs.map(mapRunToHistoryRun);
}

export default async function HistoryPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const [runs, profile] = await Promise.all([
    loadAllRuns(session.user.id),
    db.user.findUnique({ where: { id: session.user.id }, select: { avatar_url: true } }),
  ]);

  // 简单的状态聚合(展示在副标题)
  const counts = runs.reduce(
    (c, r) => {
      c[r.status] = (c[r.status] ?? 0) + 1;
      return c;
    },
    {} as Record<string, number>,
  );

  // 最新一篇 spotlight (completed only)
  const latestCompleted = runs.find((r) => r.status === "completed");

  return (
    <>
      <TopNav
        userName={session.user.name ?? "presales"}
        userEmail={session.user.email ?? ""}
        userRole={session.user.role ?? "presales"}
        userAvatarUrl={profile?.avatar_url}
      />
      <main>
        <div style={{ maxWidth: 1100, margin: "0 auto", padding: "24px 32px 80px" }}>
        {/* eyebrow */}
        <div className="at-eyebrow" style={{ marginBottom: 0 }}>
          <span className="at-eyebrow-rule" />
          <span>ARCHIVE &middot; 档案室</span>
        </div>

        {/* display heading */}
        <h1 className="at-h1" style={{ marginBottom: 28 }}>
          <em className="italic">过往的稿子,</em><br />
          都摆在这儿。
        </h1>

        {/* spotlight: 最新一篇 */}
        {latestCompleted && (
          <section
            className="at-card at-card-warm"
            style={{
              display: "grid",
              gridTemplateColumns: "auto 1fr auto",
              gap: 32,
              alignItems: "center",
              padding: "28px 32px",
              marginBottom: 22,
              position: "relative",
              overflow: "hidden",
            }}
          >
            <div style={{ position: "absolute", top: 18, right: 26 }}>
              <Sprig size={18} />
            </div>
            <div>
              <div className="at-card-eyebrow">最新一篇 · LATEST</div>
              <div
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 72,
                  lineHeight: 1,
                  letterSpacing: "-0.04em",
                  marginTop: 8,
                  fontVariantNumeric: "tabular-nums",
                  fontWeight: 400,
                }}
              >
                {latestCompleted.totalIssues ?? 0}
                <em
                  style={{
                    fontSize: 28,
                    color: "var(--terra)",
                    marginLeft: 10,
                    fontFamily: "var(--font-display)",
                    fontStyle: "italic",
                  }}
                >
                  问题
                </em>
              </div>
              <div
                className="mono"
                style={{ fontSize: 12.5, color: "var(--ink-3)", marginTop: 4 }}
              >
                {(latestCompleted.severity?.high ?? 0) > 0
                  ? `${latestCompleted.severity!.high} 高危 · `
                  : ""}
                共 {(latestCompleted.severity?.high ?? 0) + (latestCompleted.severity?.mid ?? 0) + (latestCompleted.severity?.low ?? 0)} 条
              </div>
            </div>
            <div>
              <div
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 24,
                  lineHeight: 1.25,
                  fontWeight: 400,
                }}
              >
                {latestCompleted.projectName}
              </div>
              <div
                className="mono"
                style={{ fontSize: 13, marginTop: 6, color: "var(--ink-3)" }}
              >
                {new Date(latestCompleted.uploadedAt).toLocaleString("zh-CN", { hour12: false })}
              </div>
              {latestCompleted.severity && (
                <div style={{ display: "flex", gap: 20, marginTop: 14, fontSize: 13.5 }}>
                  <span>
                    <span style={{ color: "var(--ink-3)" }}>高危</span>{" "}
                    <strong
                      style={{
                        color: "var(--terra)",
                        fontFamily: "var(--font-display)",
                        fontSize: 20,
                      }}
                    >
                      {latestCompleted.severity.high}
                    </strong>
                  </span>
                  <span>
                    <span style={{ color: "var(--ink-3)" }}>中等</span>{" "}
                    <strong style={{ fontFamily: "var(--font-display)", fontSize: 20 }}>
                      {latestCompleted.severity.mid}
                    </strong>
                  </span>
                  <span>
                    <span style={{ color: "var(--ink-3)" }}>轻微</span>{" "}
                    <strong
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize: 20,
                        color: "var(--ink-3)",
                      }}
                    >
                      {latestCompleted.severity.low}
                    </strong>
                  </span>
                </div>
              )}
            </div>
            <Link href={`/detect/${latestCompleted.runId}`} className="at-btn at-btn-solid">
              打开报告 <span className="at-btn-arrow">→</span>
            </Link>
          </section>
        )}

        {/* stats bar — 只读汇总,非可点筛选 */}
        <div
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            marginBottom: 22,
            flexWrap: "wrap",
          }}
        >
          <span
            className="mono"
            style={{
              padding: "6px 12px",
              fontSize: 12,
              borderRadius: 6,
              background: "var(--paper-2)",
              border: "1px solid var(--line)",
              color: "var(--ink-2)",
            }}
          >
            全部 {runs.length}
          </span>
          {(counts.completed ?? 0) > 0 && (
            <span
              className="mono"
              style={{
                padding: "6px 12px",
                fontSize: 12,
                borderRadius: 6,
                background: "var(--paper-2)",
                border: "1px solid var(--line)",
                color: "var(--ink-3)",
              }}
            >
              已完成 {counts.completed}
            </span>
          )}
          {(counts.running ?? 0) > 0 && (
            <span
              className="mono"
              style={{
                padding: "6px 12px",
                fontSize: 12,
                borderRadius: 6,
                background: "var(--paper-2)",
                border: "1px solid var(--line)",
                color: "var(--ink-3)",
              }}
            >
              进行中 {counts.running}
            </span>
          )}
          {(counts.queued ?? 0) > 0 && (
            <span
              className="mono"
              style={{
                padding: "6px 12px",
                fontSize: 12,
                borderRadius: 6,
                background: "var(--paper-2)",
                border: "1px solid var(--line)",
                color: "var(--ink-3)",
              }}
            >
              排队中 {counts.queued}
            </span>
          )}
          {(counts.failed ?? 0) > 0 && (
            <span
              className="mono"
              style={{
                padding: "6px 12px",
                fontSize: 12,
                borderRadius: 6,
                background: "var(--paper-2)",
                border: "1px solid var(--line)",
                color: "var(--ink-3)",
              }}
            >
              失败 {counts.failed}
            </span>
          )}
          <span style={{ fontSize: 11.5, color: "var(--ink-4)" }}>
            状态筛选即将支持
          </span>
          <div style={{ flex: 1 }} />
          <Link href="/" className="at-btn at-btn-solid" style={{ fontSize: 12.5 }}>
            + 新建检测 <span className="at-btn-arrow">→</span>
          </Link>
        </div>

        {/* breadcrumb + caption */}
        <div style={{ marginBottom: 16 }}>
          <div className="mono" style={{ fontSize: 11.5, marginBottom: 6, color: "var(--ink-3)" }}>
            <Link href="/" style={{ color: "var(--ink-3)" }}>主页</Link>
            <span style={{ margin: "0 6px", color: "var(--ink-4)" }}>/</span>
            <span style={{ color: "var(--ink-2)" }}>我的历史</span>
          </div>
          {runs.length === 100 && (
            <p style={{ fontSize: 11.5, color: "var(--ink-4)", margin: 0 }}>
              仅显示最近 100 条 · 更早记录可联系管理员
            </p>
          )}
        </div>

        <HistoryList runs={runs} />

        </div>
      </main>
    </>
  );
}
