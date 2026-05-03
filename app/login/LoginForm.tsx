"use client";

/**
 * LoginForm —— /login 页(P4 W2 重写)
 * ====================================
 *
 * 视觉:左右 50/50 分屏。左侧 Rive 动画(状态机联动表单事件),
 * 右侧浮动标签表单 + pill 黑按钮。Footer 右下角 12px 灰字署名。
 *
 * 完全基于 W1 共用组件(FloatingLabelInput / Button / Spinner)+ 设计 token,
 * 不写任何一次性 hex 色 / 一次性 transition。
 *
 * Rive 状态机(来源 https://rive.app/marketplace/27152-51162-/):
 *   - status: 0=默认 / 1=focus / 2=密码可见
 *   - correct: trigger,登录成功
 *   - wrong:   trigger,登录失败 + 表单 shake 0.4s
 *   - display: bool,密码可见性同步
 *
 * 复用 P3 Task 6 的 signIn/错误映射逻辑(教官式克制文案)。
 */

import * as React from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useRive, useStateMachineInput } from "@rive-app/react-canvas";
import { Button, FloatingLabelInput } from "@/components/ui";

const LOCKED_PREFIX = "ACCOUNT_LOCKED:";
const STATE_MACHINE_NAME = "State Machine 1";

function formatLockoutMessage(raw: string): string {
  const ms = Number.parseInt(raw.slice(LOCKED_PREFIX.length), 10);
  if (!Number.isFinite(ms) || ms <= 0) {
    return "账号已锁定,请稍后再试,或联系管理员。";
  }
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  return `账号已锁定,约 ${minutes} 分钟后再试,或联系管理员。`;
}

function mapError(rawError: string): string {
  if (rawError.includes(LOCKED_PREFIX)) {
    const idx = rawError.indexOf(LOCKED_PREFIX);
    return formatLockoutMessage(rawError.slice(idx));
  }
  if (rawError === "CredentialsSignin") return "邮箱或密码不正确。";
  return rawError;
}

export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = params.get("callbackUrl") ?? "/";

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [shaking, setShaking] = React.useState(false);

  /* ---------------- Rive 集成 ---------------- */

  const { rive, RiveComponent } = useRive({
    src: "/riv/illustration.riv",
    stateMachines: STATE_MACHINE_NAME,
    autoplay: true,
  });

  const statusInput = useStateMachineInput(rive, STATE_MACHINE_NAME, "status");
  const correctTrigger = useStateMachineInput(rive, STATE_MACHINE_NAME, "correct");
  const wrongTrigger = useStateMachineInput(rive, STATE_MACHINE_NAME, "wrong");
  const displayInput = useStateMachineInput(rive, STATE_MACHINE_NAME, "display");
  // mouseX / mouseY:控制角色眼睛跟随鼠标(Rive marketplace 状态机定义的 inputs)
  const mouseXInput = useStateMachineInput(rive, STATE_MACHINE_NAME, "mouseX");
  const mouseYInput = useStateMachineInput(rive, STATE_MACHINE_NAME, "mouseY");

  // 密码可见性 → Rive display 联动
  React.useEffect(() => {
    if (displayInput) displayInput.value = showPassword;
    if (statusInput) statusInput.value = showPassword ? 2 : 1;
  }, [showPassword, displayInput, statusInput]);

  // 全局鼠标坐标 → Rive mouseX/mouseY(用户在右侧填表时,左侧角色眼睛仍能跟随)
  React.useEffect(() => {
    if (!mouseXInput || !mouseYInput) return;
    const handler = (e: MouseEvent) => {
      mouseXInput.value = e.clientX;
      mouseYInput.value = e.clientY;
    };
    window.addEventListener("mousemove", handler);
    return () => window.removeEventListener("mousemove", handler);
  }, [mouseXInput, mouseYInput]);

  function setRiveStatus(value: 0 | 1 | 2) {
    if (statusInput) statusInput.value = value;
  }

  /* ---------------- Submit ---------------- */

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
        callbackUrl,
      });
      if (!res) {
        setError("登录请求失败,请重试。");
        if (wrongTrigger) wrongTrigger.fire();
        triggerShake();
        return;
      }
      if (res.error) {
        setError(mapError(res.error));
        if (wrongTrigger) wrongTrigger.fire();
        triggerShake();
        return;
      }
      // 成功:Rive correct + 跳转
      if (correctTrigger) correctTrigger.fire();
      // 给 Rive 短暂播放成功动画的时间(220ms,跟 design token ease-out 同 grade)
      setTimeout(() => {
        router.push(callbackUrl);
        router.refresh();
      }, 220);
    } finally {
      setPending(false);
    }
  }

  function triggerShake() {
    setShaking(true);
    setTimeout(() => setShaking(false), 400);
  }

  /* ---------------- Render ---------------- */

  return (
    <main className="min-h-screen flex bg-surface">
      {/* 左 50%:Rive 插画区 */}
      <aside
        className="hidden lg:flex lg:w-1/2 items-center justify-center bg-surface-2 relative"
        aria-hidden="true"
      >
        <div className="w-full max-w-lg aspect-square">
          <RiveComponent className="w-full h-full" />
        </div>
      </aside>

      {/* 右 50%:表单区 */}
      <section className="flex-1 lg:w-1/2 flex items-center justify-center px-8 py-12">
        <form
          onSubmit={onSubmit}
          noValidate
          className={[
            "w-full max-w-sm",
            shaking && "animate-shake",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <header className="mb-10">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">登录 doc-scorer</h1>
            <p className="mt-1.5 text-sm text-ink-soft">售前文档预审</p>
          </header>

          <div className="space-y-4">
            <FloatingLabelInput
              label="邮箱"
              type="email"
              required
              autoComplete="email"
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onFocus={() => setRiveStatus(1)}
              onBlur={() => !showPassword && setRiveStatus(0)}
            />

            <div className="relative">
              <FloatingLabelInput
                label="密码"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onFocus={() => setRiveStatus(showPassword ? 2 : 1)}
                onBlur={() => !showPassword && setRiveStatus(0)}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "隐藏密码" : "显示密码"}
                aria-pressed={showPassword}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-mute hover:text-ink transition-colors duration-150 ease-out-quart"
              >
                {showPassword ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            </div>

            {error && (
              <p className="text-sm text-bad font-medium" role="alert" aria-live="polite">
                {error}
              </p>
            )}

            <Button type="submit" variant="primary" size="lg" loading={pending} fullWidth>
              {pending ? "登录中..." : "登录"}
            </Button>
          </div>

          <p className="mt-8 text-xs text-ink-mute">首次登录请联系管理员开通账号</p>
        </form>
      </section>

      {/* Footer 极度低调署名(brief Open Q 选项 B) */}
      <footer
        className="fixed bottom-4 right-4 text-[10px] text-ink-mute/60 tracking-wide pointer-events-none select-none"
        aria-label="动画署名"
      >
        Animation by 快乐猩猪 · CC BY 4.0
      </footer>
    </main>
  );
}

/* ---------------- Icons(无 icon 库,自写 SVG) ---------------- */

function EyeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.5 0-10-7-10-7a18.45 18.45 0 0 1 4.06-5.06" />
      <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c6.5 0 10 7 10 7a18.45 18.45 0 0 1-2.16 3.19" />
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <line x1="2" y1="2" x2="22" y2="22" />
    </svg>
  );
}
