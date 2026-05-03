/**
 * /register —— 注册页占位(P4 W2 spec 加 Sign Up 链接,完整功能下一阶段做)
 *
 * 当前:简单提示 + 链接回登录。
 * 下一阶段实现:
 *  - POST /api/auth/register (创建 User,默认 role=presales,is_active=true)
 *  - 邮箱唯一性校验 + bcrypt 密码哈希
 *  - 注册成功后自动登录(signIn 调用)
 *  - 邮箱验证流程(P5 接 SMTP 后真发邮件)
 */

import Link from "next/link";

export const metadata = {
  title: "注册 · doc-scorer",
};

export default function RegisterPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-surface px-8">
      <div className="w-full max-w-sm text-center">
        <h1
          className="font-display text-4xl font-medium text-ink tracking-tight select-none mb-3"
          aria-label="doc-scorer"
        >
          doc-scorer
        </h1>
        <p className="text-sm text-ink-soft mb-12">注册新账号</p>

        <div className="border border-rule rounded-lg bg-surface-2 px-6 py-12">
          <p className="text-sm text-ink-soft leading-relaxed">
            注册功能正在开发中。
            <br />
            完整实现将在下一阶段上线。
          </p>
        </div>

        <p className="mt-8 text-xs text-ink-mute">
          已有账号?{" "}
          <Link href="/login" className="text-ink font-medium hover:underline">
            返回登录
          </Link>
        </p>
      </div>
    </main>
  );
}
