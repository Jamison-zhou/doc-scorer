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
import { TopNav } from "@/components/business/TopNav";
import { Avatar } from "@/components/admin/Avatar";
import { ChangePasswordForm } from "./ChangePasswordForm";

export const metadata = {
  title: "账号设置 · doc-scorer",
};

export const dynamic = "force-dynamic";

const ROLE_LABEL = { presales: "售前", product: "产品", admin: "管理员" } as const;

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
      daily_quota: true,
      last_login_at: true,
      created_at: true,
    },
  });
  if (!user) redirect("/login");

  // 个人 30 天用量(检测次数 + token 总量)
  const since30 = new Date(Date.now() - 30 * 86_400_000);
  const since7 = new Date(Date.now() - 7 * 86_400_000);
  const [runs30, runs7, tokenAgg] = await Promise.all([
    db.detectionRun.count({ where: { user_id: user.id, started_at: { gte: since30 } } }),
    db.detectionRun.count({ where: { user_id: user.id, started_at: { gte: since7 } } }),
    db.lLMCallTrace.aggregate({
      where: { run: { user_id: user.id }, called_at: { gte: since30 } },
      _sum: { tokens_input: true, tokens_output: true },
    }),
  ]);
  const tokensIn = Number(tokenAgg._sum.tokens_input ?? 0);
  const tokensOut = Number(tokenAgg._sum.tokens_output ?? 0);

  return (
    <>
      <TopNav
        userName={user.name}
        userEmail={user.email ?? ""}
        userRole={user.role}
      />
      <main
        style={{
          maxWidth: 720,
          margin: "0 auto",
          padding: "32px 24px 80px",
          background: "var(--bg)",
          minHeight: "calc(100vh - 48px)",
        }}
      >
        <div className="muted" style={{ fontSize: 11.5, marginBottom: 8 }}>
          <Link href="/" style={{ color: "var(--ink-3)" }}>主页</Link>
          <span style={{ margin: "0 6px", color: "var(--ink-4)" }}>/</span>
          <span style={{ color: "var(--ink-2)" }}>账号设置</span>
        </div>
        <h1 className="page-title" style={{ marginBottom: 8 }}>账号设置</h1>
        <p className="page-sub" style={{ marginBottom: 24 }}>
          查看自己的账号信息 · 修改密码
        </p>

        {/* 个人信息卡 */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "auto 1fr",
            gap: 18,
            alignItems: "flex-start",
            padding: "20px 22px",
            background: "var(--panel)",
            border: "1px solid var(--line)",
            borderRadius: "var(--r-md)",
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
              <Field k="每日检测配额" v={<span className="mono tnum">{user.daily_quota}/日</span>} />
              <Field k="最近登录时间" v={<span className="mono">{user.last_login_at ? fmtFull(user.last_login_at) : "—"}</span>} />
              <Field k="账号创建时间" v={<span className="mono">{fmtFull(user.created_at)}</span>} />
            </dl>

            <div className="muted" style={{ fontSize: 11, marginTop: 14, lineHeight: 1.6 }}>
              账号信息由管理员维护;邮箱 / 手机号 / 角色 / 配额的修改请联系管理员。
            </div>
          </div>
        </div>

        {/* 个人用量 */}
        <div className="section-title" style={{ marginBottom: 8 }}>我的用量</div>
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

        {/* 改密码 */}
        <ChangePasswordForm />
      </main>
    </>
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
    <div className="kpi">
      <div className="lbl">{label}</div>
      <div className="num tnum">{num}{sub && <small style={{ marginLeft: 4 }}>{sub}</small>}</div>
    </div>
  );
}

function fmtFull(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
