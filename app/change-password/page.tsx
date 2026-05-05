/**
 * /change-password — 强制改密页 (Server Component)
 *
 * 触发: User.password_must_change = true 时,middleware 把所有请求强制重定向到这里.
 * 改密成功后,/api/me/password 会清 password_must_change flag,但 JWT 里仍是旧值,
 * 用户必须 signOut 重新登录才能进其他页面 (页面里直接强制 signOut + 跳 /login).
 *
 * 不允许跳过 — 没有"暂不修改"按钮.
 */

import { redirect } from "next/navigation";
import { auth } from "@/lib/platform/auth";
import { ForceChangePasswordForm } from "./ForceChangePasswordForm";

export const metadata = {
  title: "首次登录 · 请修改密码",
};

export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  // 如果用户已改密 (password_must_change=false),直接跳主页
  if (!session.user.password_must_change) redirect("/");

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: "40px 20px",
      }}
    >
      <div
        className="at-card"
        style={{
          width: "100%",
          maxWidth: 420,
        }}
      >
        {/* ✦ wordmark */}
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 8,
            marginBottom: 20,
          }}
        >
          <em
            style={{
              fontFamily: "var(--font-display, 'Fraunces', Georgia, serif)",
              fontSize: 22,
              color: "var(--terra, oklch(0.55 0.16 35))",
              fontStyle: "italic",
            }}
          >
            ✦
          </em>
          <span
            style={{
              fontFamily: "var(--font-display, 'Fraunces', Georgia, serif)",
              fontSize: 20,
              fontWeight: 400,
              letterSpacing: "-0.02em",
              color: "var(--ink)",
            }}
          >
            doc-scorer
          </span>
        </div>

        <h1
          style={{
            fontFamily: "var(--font-display, 'Fraunces', Georgia, serif)",
            fontSize: 24,
            fontWeight: 400,
            letterSpacing: "-0.02em",
            margin: 0,
            marginBottom: 6,
            color: "var(--ink)",
          }}
        >
          首次登录 · <em style={{ color: "var(--terra, oklch(0.55 0.16 35))", fontStyle: "italic" }}>请修改密码</em>
        </h1>
        <p
          style={{ fontSize: 13, lineHeight: 1.6, margin: 0, marginBottom: 20, color: "var(--ink-3)" }}
        >
          为了账号安全, 你需要把初始密码改成一个只有你知道的新密码后才能进入系统.
        </p>
        <ForceChangePasswordForm userName={session.user.name} />
      </div>
    </main>
  );
}
