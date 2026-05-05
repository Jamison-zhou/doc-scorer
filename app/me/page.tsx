/**
 * /me —— 业务端账号设置页 (Server Component)
 *
 * 内容:
 *   1. 个人信息卡 (头像 + 姓名/email/phone/role/quota/最近登录/创建时间)
 *   2. 改密码表单 (client component)
 *
 * 不允许:改 email/role/quota (那是 admin 工具,业务端只读)。
 */

import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { checkUserDailyQuota } from "@/lib/platform/rateLimit";
import { TopNav } from "@/components/business/TopNav";
import { Avatar } from "@/components/admin/Avatar";
import { ChangePasswordForm } from "./ChangePasswordForm";

export const metadata = {
  title: "账号设置 · doc-scorer",
};

export const dynamic = "force-dynamic";

const ROLE_LABEL: Record<string, string> = {
  presales: "售前",
  pm: "PM",
  director: "总监",
  admin: "管理员",
  // legacy 已合并到 pm
  product: "PM",
  product_new: "PM",
  region_pm: "PM",
  standards_pm: "PM",
};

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

  // 今日配额 + 个人 30 天用量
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
  const quotaRemaining = Math.max(0, quotaLimit - quotaUsed);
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
      <main
        style={{
          maxWidth: 720,
          margin: "0 auto",
          padding: "32px 24px 80px",
          minHeight: "calc(100vh - 48px)",
        }}
      >
        <div className="muted" style={{ fontSize: 11.5, marginBottom: 8 }}>
          <Link href="/" style={{ color: "var(--ink-3)" }}>主页</Link>
          <span style={{ margin: "0 6px", color: "var(--ink-4)" }}>/</span>
          <span style={{ color: "var(--ink-2)" }}>账号设置</span>
        </div>
        <h1
          style={{
            fontFamily: "var(--font-display, 'Fraunces', Georgia, serif)",
            fontSize: 32,
            fontWeight: 400,
            letterSpacing: "-0.02em",
            color: "var(--ink)",
            margin: 0,
            marginBottom: 6,
          }}
        >
          账号设置
        </h1>
        <p style={{ fontSize: 14, color: "var(--ink-3)", margin: 0, marginBottom: 24 }}>
          查看自己的账号信息 · 修改密码
        </p>

        {/* 个人信息卡 */}
        <div
          className="at-card"
          style={{
            display: "grid",
            gridTemplateColumns: "auto 1fr",
            gap: 18,
            alignItems: "flex-start",
            marginBottom: 24,
          }}
        >
          <Avatar name={user.name} size={56} />
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 8 }}>
              <h2
                style={{
                  fontSize: 20,
                  fontWeight: 600,
                  letterSpacing: "-0.01em",
                  color: "var(--ink)",
                  margin: 0,
                }}
              >
                {user.name}
              </h2>
              <span className={`role-pill ${user.role}`}>
                <span className="d" />
                {ROLE_LABEL[user.role]}
              </span>
            </div>

            <dl
              style={{
                display: "grid",
                gridTemplateColumns: "auto 1fr",
                columnGap: 18,
                rowGap: 8,
                fontSize: 12.5,
                margin: 0,
              }}
            >
              <Field k="邮箱" v={user.email ? <span className="mono">{user.email}</span> : <span className="muted-2">未绑定</span>} />
              <Field k="手机号" v={user.phone ? <span className="mono">{user.phone}</span> : <span className="muted-2">未绑定</span>} />
              <Field k="每日检测配额" v={user.daily_quota == null ? <span className="mono" style={{ color: "var(--ok)" }}>无上限</span> : <span className="mono tnum">{user.daily_quota}/日</span>} />
              <Field k="最近登录时间" v={<span className="mono">{user.last_login_at ? fmtFull(user.last_login_at) : "—"}</span>} />
              <Field k="账号创建时间" v={<span className="mono">{fmtFull(user.created_at)}</span>} />
            </dl>

            <div className="muted" style={{ fontSize: 11, marginTop: 14, lineHeight: 1.6 }}>
              账号信息由管理员维护;邮箱 / 手机号 / 角色 / 配额的修改请联系管理员。
            </div>
          </div>
        </div>

        {/* 今日配额卡 */}
        <SectionLabel>今日配额</SectionLabel>
        <QuotaCard used={quotaUsed} limit={quotaLimit} remaining={quotaRemaining} resetAt={quotaResetAt} />

        {/* 个人用量 */}
        <SectionLabel style={{ marginTop: 24 }}>我的用量</SectionLabel>
        <div
          className="kpi-grid"
          style={{ gridTemplateColumns: "repeat(4, 1fr)", marginBottom: 24 }}
        >
          <UsageKpi label="近 30 天检测" num={runs30.toLocaleString()} sub="次" />
          <UsageKpi label="近 7 天检测" num={runs7.toLocaleString()} sub="次" />
          <UsageKpi label="近 30 天输入 tokens" num={tokensIn.toLocaleString()} sub="累计" />
          <UsageKpi label="近 30 天输出 tokens" num={tokensOut.toLocaleString()} sub="累计" />
        </div>
        <div className="muted-2" style={{ fontSize: 11.5, marginTop: -16, marginBottom: 24, lineHeight: 1.6 }}>
          tokens 是 AI 模型的计费单位。当日检测次数上限由管理员配置,如需调整请联系管理员。
        </div>

        {/* 近 30 次检测中最常出现的问题 (#A 个人化反馈循环) */}
        <SectionLabel style={{ marginTop: 8 }}>近 30 次检测中,你最常出现的问题</SectionLabel>
        <PatternPanel patterns={topPatterns} />

        {/* 改密码 */}
        <ChangePasswordForm />
      </main>
    </>
  );
}

function SectionLabel({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div
      style={{
        fontSize: 11,
        fontFamily: "var(--font-mono)",
        letterSpacing: "0.18em",
        textTransform: "uppercase",
        color: "var(--ink-3)",
        fontWeight: 600,
        marginBottom: 8,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function Field({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <>
      <dt
        style={{
          color: "var(--ink-3)",
          fontSize: 10.5,
          textTransform: "uppercase",
          letterSpacing: "0.06em",
          alignSelf: "center",
          margin: 0,
        }}
      >
        {k}
      </dt>
      <dd style={{ color: "var(--ink)", margin: 0 }}>{v}</dd>
    </>
  );
}

function UsageKpi({ label, num, sub }: { label: string; num: string; sub?: string }) {
  return (
    <div className="at-card" style={{ padding: "18px 22px", display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="at-card-eyebrow">{label}</div>
      <div style={{
        fontFamily: "var(--font-display)",
        fontSize: 44,
        lineHeight: 1,
        fontWeight: 400,
        letterSpacing: "-0.025em",
        fontVariantNumeric: "tabular-nums",
        color: "var(--ink)",
        display: "flex",
        alignItems: "baseline",
        gap: 8,
      }}>
        {num}
        {sub && (
          <span style={{
            fontFamily: "var(--font-sans)",
            fontSize: 13,
            color: "var(--ink-3)",
            fontWeight: 400,
            letterSpacing: 0,
          }}>{sub}</span>
        )}
      </div>
    </div>
  );
}

function QuotaCard({
  used,
  limit,
  remaining,
  resetAt,
}: {
  used: number;
  limit: number;
  remaining: number;
  resetAt: Date;
}) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const warn = remaining <= 5;
  const barColor = warn ? "oklch(0.6 0.15 60)" : "var(--accent)";
  const resetHours = Math.ceil((resetAt.getTime() - Date.now()) / 3_600_000);

  return (
    <div
      className="at-card"
      style={{
        marginBottom: 24,
        ...(warn ? { border: "1px solid oklch(0.82 0.08 60)" } : {}),
      }}
    >
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 10 }}>
        <span style={{ fontSize: 28, fontWeight: 600, fontVariantNumeric: "tabular-nums", color: warn ? "oklch(0.5 0.15 60)" : "var(--ink)" }}>
          {used}
          <span style={{ fontSize: 16, fontWeight: 400, color: "var(--ink-3)", marginLeft: 4 }}>
            / {Number.isFinite(limit) ? limit : "∞"}
          </span>
        </span>
        {warn && (
          <span
            style={{
              fontSize: 11.5,
              color: "oklch(0.5 0.15 60)",
              background: "oklch(0.97 0.04 80)",
              border: "1px solid oklch(0.82 0.08 60)",
              borderRadius: 99,
              padding: "2px 9px",
            }}
          >
            剩余 {remaining} 次
          </span>
        )}
      </div>

      {/* progress bar */}
      <div
        style={{
          height: 6,
          borderRadius: 3,
          background: "var(--hover)",
          overflow: "hidden",
          marginBottom: 10,
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${pct}%`,
            background: barColor,
            borderRadius: 3,
            transition: "width 400ms ease",
          }}
        />
      </div>

      <div className="muted" style={{ fontSize: 11.5, lineHeight: 1.5 }}>
        今日已用 <strong className="tnum">{used}</strong> 次 · 剩余{" "}
        <strong className="tnum">{Number.isFinite(remaining) ? remaining : "∞"}</strong> 次
        {resetHours > 0 && (
          <> · 约 <strong>{resetHours}</strong> 小时后重置</>
        )}
        {resetHours <= 0 && <> · 即将重置</>}
      </div>
    </div>
  );
}

function fmtFull(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

interface PatternRow {
  category: string;
  hit_count: number;
  last_30d_count: number;
  prev_30d_count: number;
}

function PatternPanel({ patterns }: { patterns: PatternRow[] }) {
  if (patterns.length === 0) {
    return (
      <div
        className="at-card"
        style={{
          marginBottom: 24,
          fontSize: 13,
          color: "var(--ink-3)",
          textAlign: "center",
        }}
      >
        暂无数据 — 提交几份文档后这里会显示你最常出现的问题
      </div>
    );
  }

  return (
    <div
      className="at-card"
      style={{ marginBottom: 24, padding: "16px 22px" }}
    >
      <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
        {patterns.map((p, idx) => {
          const trend = Math.round(
            ((p.last_30d_count - p.prev_30d_count) / Math.max(p.prev_30d_count, 1)) * 100,
          );
          const isRising = trend > 0;
          const trendLabel = trend > 0 ? `↑ +${trend}%` : trend < 0 ? `↓ ${trend}%` : "—";
          const trendColor = isRising ? "oklch(0.50 0.20 15)" : "oklch(0.42 0.14 150)";
          const risingFast = isRising && trend >= 50;

          return (
            <li
              key={p.category}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "9px 0",
                borderBottom: idx < patterns.length - 1 ? "1px solid var(--line)" : "none",
              }}
            >
              <span
                style={{
                  flexShrink: 0,
                  width: 20,
                  height: 20,
                  borderRadius: "50%",
                  background: "var(--hover)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 11,
                  fontWeight: 600,
                  color: "var(--ink-3)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {idx + 1}
              </span>
              <span
                style={{
                  flex: 1,
                  fontSize: 13,
                  color: "var(--ink)",
                  fontWeight: 500,
                  minWidth: 0,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {p.category}
                {risingFast && (
                  <span
                    style={{
                      marginLeft: 8,
                      fontSize: 11,
                      color: "oklch(0.50 0.20 15)",
                      background: "oklch(0.97 0.07 15)",
                      border: "1px solid oklch(0.85 0.12 15)",
                      borderRadius: 99,
                      padding: "1px 7px",
                    }}
                  >
                    近期出现频率上升
                  </span>
                )}
              </span>
              <span
                style={{
                  flexShrink: 0,
                  fontSize: 13,
                  fontWeight: 600,
                  fontVariantNumeric: "tabular-nums",
                  color: "var(--ink-2)",
                }}
              >
                出现 {p.hit_count} 次
              </span>
              <span
                style={{
                  flexShrink: 0,
                  fontSize: 11.5,
                  fontWeight: 400,
                  color: "var(--ink-3)",
                  minWidth: 70,
                  textAlign: "right",
                }}
              >
                近 30 天 {p.last_30d_count} 次
              </span>
              <span
                style={{
                  flexShrink: 0,
                  fontSize: 11.5,
                  fontWeight: 500,
                  color: trendColor,
                  minWidth: 54,
                  textAlign: "right",
                }}
              >
                {trendLabel}
              </span>
            </li>
          );
        })}
      </ol>
      <p
        className="muted"
        style={{ fontSize: 11.5, marginTop: 12, marginBottom: 0, lineHeight: 1.6 }}
      >
        改进建议: 查看「标准模块」中相同主题的标准方案 →
        <a href="/standards" style={{ marginLeft: 4, color: "var(--accent)" }}>标准模块库</a>
      </p>
    </div>
  );
}
