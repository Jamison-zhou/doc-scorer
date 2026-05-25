/**
 * /me —— 业务端账号设置页 (Server Component)
 *
 * 三块: 账号设置(头像+密码) / 个人信息(只读) / 我的用量
 */

import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { checkUserDailyQuota } from "@/lib/platform/rateLimit";
import { quotaRemainingValue } from "@/lib/platform/quotaDisplay";
import { TopNav } from "@/components/business/TopNav";
import { AccountSettingsCard } from "@/components/business/AccountSettingsCard";
import { ProfileReadonlyCard } from "@/components/business/ProfileReadonlyCard";

export const metadata = {
  title: "账号设置 · doc-scorer",
};

export const dynamic = "force-dynamic";

export default async function MePage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      phone: true,
      name: true,
      role: true,
      avatar_url: true,
      daily_quota: true,
      last_login_at: true,
      created_at: true,
    },
  });
  if (!user) redirect("/login");

  const since30 = new Date(Date.now() - 30 * 86_400_000);
  const since7 = new Date(Date.now() - 7 * 86_400_000);
  const [quotaResult, runs30, runs7, tokenAgg, topPatterns] = await Promise.all([
    checkUserDailyQuota(user.id),
    db.detectionRun.count({ where: { user_id: user.id, started_at: { gte: since30 } } }),
    db.detectionRun.count({ where: { user_id: user.id, started_at: { gte: since7 } } }),
    db.lLMCallTrace.aggregate({
      where: { run: { user_id: user.id }, called_at: { gte: since30 } },
      _sum: { tokens_input: true, tokens_output: true },
    }),
    db.userPattern.findMany({
      where: { user_id: user.id },
      orderBy: { hit_count: "desc" },
      take: 5,
      select: {
        category: true,
        hit_count: true,
        last_30d_count: true,
        prev_30d_count: true,
      },
    }),
  ]);
  const quotaUsed = quotaResult.used;
  const quotaLimit = quotaResult.limit;
  const quotaRemaining = quotaRemainingValue(quotaResult.used, quotaResult.limit);
  const quotaResetAt = quotaResult.resetAt;
  const tokensIn = Number(tokenAgg._sum.tokens_input ?? 0);
  const tokensOut = Number(tokenAgg._sum.tokens_output ?? 0);

  return (
    <>
      <TopNav
        userName={user.name}
        userEmail={user.email ?? ""}
        userRole={user.role}
        userAvatarUrl={user.avatar_url}
        quota={{ used: quotaUsed, limit: quotaLimit, remaining: quotaRemaining }}
      />
      <main>
        <div className="me-page">
          <header className="me-page-head">
            <div className="muted" style={{ fontSize: 11.5, marginBottom: 8 }}>
              <Link href="/" style={{ color: "var(--ink-3)" }}>
                主页
              </Link>
              <span style={{ margin: "0 6px", color: "var(--ink-4)" }}>/</span>
              <span style={{ color: "var(--ink-2)" }}>账号设置</span>
            </div>
            <h1 className="me-page-title">账号设置</h1>
            <p className="me-page-sub">头像、密码与个人用量</p>
          </header>

          <div className="me-stack">
            <AccountSettingsCard
              user={{
                name: user.name,
                role: user.role,
                avatar_url: user.avatar_url,
              }}
            />

            <ProfileReadonlyCard
              user={{
                email: user.email,
                phone: user.phone,
                last_login_at: user.last_login_at,
                created_at: user.created_at,
              }}
            />

            <UsageOverviewCard
              quota={{ used: quotaUsed, limit: quotaLimit, remaining: quotaRemaining, resetAt: quotaResetAt }}
              runs30={runs30}
              runs7={runs7}
              tokensIn={tokensIn}
              tokensOut={tokensOut}
              patterns={topPatterns}
            />
          </div>
        </div>
      </main>
    </>
  );
}

interface QuotaProps {
  used: number;
  limit: number;
  remaining: number | null;
  resetAt: Date;
}

interface PatternRow {
  category: string;
  hit_count: number;
  last_30d_count: number;
  prev_30d_count: number;
}

function UsageOverviewCard({
  quota,
  runs30,
  runs7,
  tokensIn,
  tokensOut,
  patterns,
}: {
  quota: QuotaProps;
  runs30: number;
  runs7: number;
  tokensIn: number;
  tokensOut: number;
  patterns: PatternRow[];
}) {
  const { used, limit, remaining, resetAt } = quota;
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const warn = remaining != null && remaining <= 5;
  const resetHours = Math.ceil((resetAt.getTime() - Date.now()) / 3_600_000);

  return (
    <div className="at-card">
      <div className="at-card-eyebrow" style={{ marginBottom: 16 }}>
        USAGE · 我的用量
      </div>

      <div style={{ marginBottom: 20 }}>
        <div className="me-quota-head">
          <span className="me-section-label" style={{ margin: 0 }}>
            今日配额
          </span>
          <span className={`me-quota-num${warn ? " is-warn" : ""}`}>
            {used}
            <span>/ {Number.isFinite(limit) ? limit : "∞"}</span>
          </span>
        </div>

        <div className={`me-quota-bar${warn ? " is-warn" : ""}`}>
          <div className={`me-quota-fill${warn ? " is-warn" : ""}`} style={{ width: `${pct}%` }} />
        </div>

        <div className="muted" style={{ fontSize: 11.5, lineHeight: 1.55 }}>
          剩余 <strong className="tnum">{remaining == null ? "∞" : remaining}</strong> 次
          {warn && <span style={{ marginLeft: 8, color: "oklch(0.5 0.15 60)" }}>配额即将用尽</span>}
          {resetHours > 0 && (
            <>
              {" "}
              · 约 <strong className="tnum">{resetHours}</strong> 小时后重置
            </>
          )}
          {resetHours <= 0 && <> · 即将重置</>}
        </div>
      </div>

      <div className="me-stat-grid">
        <UsageStat label="近 30 天检测" num={runs30.toLocaleString()} sub="次" />
        <UsageStat label="近 7 天检测" num={runs7.toLocaleString()} sub="次" />
        <UsageStat label="近 30 天输入 tokens" num={tokensIn.toLocaleString()} sub="累计" />
        <UsageStat label="近 30 天输出 tokens" num={tokensOut.toLocaleString()} sub="累计" />
      </div>

      <p className="me-footnote" style={{ marginTop: 0, marginBottom: 20 }}>
        tokens 为 AI 模型计费单位,仅作用量统计,不受日检测次数限制。检测次数上限由管理员配置,如需调整请联系管理员。
      </p>

      <hr className="me-divider" style={{ margin: "0 0 16px" }} />

      <p className="me-section-label">历史检测中,你最常出现的问题类型</p>

      {patterns.length === 0 ? (
        <div className="me-empty">暂无数据,提交几份文档后这里会显示你最常出现的问题</div>
      ) : (
        <ol className="me-pattern-list">
          {patterns.map((p, idx) => {
            const risingFast =
              p.prev_30d_count > 0 &&
              p.last_30d_count > p.prev_30d_count &&
              Math.round(((p.last_30d_count - p.prev_30d_count) / p.prev_30d_count) * 100) >= 50;
            let trendLabel: string;
            let trendColor: string;
            if (p.prev_30d_count === 0 && p.last_30d_count > 0) {
              trendLabel = "新出现";
              trendColor = "var(--ink-3)";
            } else if (p.prev_30d_count === 0) {
              trendLabel = "—";
              trendColor = "var(--ink-4)";
            } else {
              const trend = Math.round(
                ((p.last_30d_count - p.prev_30d_count) / p.prev_30d_count) * 100,
              );
              const isRising = trend > 0;
              trendLabel = trend > 0 ? `+${trend}%` : trend < 0 ? `${trend}%` : "—";
              trendColor = isRising ? "oklch(0.50 0.20 15)" : trend < 0 ? "oklch(0.42 0.14 150)" : "var(--ink-4)";
            }

            return (
              <li key={p.category} className="me-pattern-row">
                <span className="me-pattern-rank">{idx + 1}</span>
                <span className="me-pattern-name">
                  {p.category}
                  {risingFast && (
                    <span
                      style={{
                        marginLeft: 8,
                        fontSize: 10.5,
                        color: "oklch(0.50 0.20 15)",
                        background: "oklch(0.97 0.07 15)",
                        border: "1px solid oklch(0.85 0.12 15)",
                        borderRadius: 99,
                        padding: "1px 7px",
                        fontWeight: 500,
                      }}
                    >
                      近期上升
                    </span>
                  )}
                </span>
                <span className="me-pattern-count">
                  {p.hit_count} 次 · 近30天 {p.last_30d_count}
                </span>
                <span className="me-pattern-trend" style={{ color: trendColor }}>
                  {trendLabel}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {patterns.length > 0 && (
        <p className="me-footnote" style={{ marginBottom: 0 }}>
          对比历史记录找改进方向:
          <Link href="/history" style={{ marginLeft: 4, color: "var(--accent)" }}>
            历史检测记录
          </Link>
        </p>
      )}
    </div>
  );
}

function UsageStat({ label, num, sub }: { label: string; num: string; sub?: string }) {
  return (
    <div className="me-stat-cell">
      <div className="me-stat-label">{label}</div>
      <div className="me-stat-num">
        {num}
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}
