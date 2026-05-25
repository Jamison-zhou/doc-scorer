/**
 * /history —— 业务端"我的检测历史"独立页 (Wave 2A Atelier 化)
 *
 * 主页下半的 HistoryList 只显示最近 10 条;/history 显示最近 100 条。
 * 状态统计 badge 可点击筛选 (客户端,同步 ?status= URL)。
 */

import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { TopNav } from "@/components/business/TopNav";
import { Sprig } from "@/components/ui/Sprig";
import { HistoryArchivePanel } from "@/components/business/HistoryArchivePanel";
import { type HistoryRun } from "../HistoryList";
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

  const latestCompleted = runs.find((r) => r.status === "completed");
  const atCap = runs.length === 100;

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
        <div className="at-eyebrow" style={{ marginBottom: 0 }}>
          <span className="at-eyebrow-rule" />
          <span>ARCHIVE &middot; 档案室</span>
        </div>

        <h1 className="at-h1" style={{ marginBottom: 28 }}>
          <em className="italic">过往的稿子,</em><br />
          都摆在这儿。
        </h1>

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

        <Suspense fallback={null}>
          <HistoryArchivePanel runs={runs} atCap={atCap} />
        </Suspense>

        </div>
      </main>
    </>
  );
}
