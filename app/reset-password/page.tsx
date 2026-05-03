/**
 * /reset-password —— 重置密码页占位(P4 W2 spec 加忘记密码链接,完整功能下一阶段做)
 *
 * 当前:简单提示 + 链接回登录。
 * 下一阶段实现:
 *  - 输入邮箱 → POST /api/auth/reset-request
 *  - 后端发邮件含 reset token(P5 接 SMTP 后真发,当前 dev 期 console.log token)
 *  - 用户点邮件链接 /reset-password/[token] → 输入新密码 → POST /api/auth/reset-confirm
 *  - 用 VerificationToken 表(P3 schema 已建)存 reset token
 */

import Link from "next/link";

export const metadata = {
  title: "重置密码 · doc-scorer",
};

export default function ResetPasswordPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-surface px-8">
      <div className="w-full max-w-sm text-center">
        <h1
          className="font-display text-4xl font-medium text-ink tracking-tight select-none mb-3"
          aria-label="doc-scorer"
        >
          doc-scorer
        </h1>
        <p className="text-sm text-ink-soft mb-12">重置密码</p>

        <div className="border border-rule rounded-lg bg-surface-2 px-6 py-12">
          <p className="text-sm text-ink-soft leading-relaxed">
            重置密码功能正在开发中。
            <br />
            当前请联系管理员。
          </p>
        </div>

        <p className="mt-8 text-xs text-ink-mute">
          <Link href="/login" className="text-ink font-medium hover:underline">
            返回登录
          </Link>
        </p>
      </div>
    </main>
  );
}
