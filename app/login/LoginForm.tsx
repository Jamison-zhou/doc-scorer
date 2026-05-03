"use client";

/**
 * LoginForm —— /login 页(P4 W2 Rive-style makeover)
 * ====================================================
 *
 * 灵感:rive.app/login 官方登录页(深色左半屏 + 大宽字距 wordmark + 文字 Show password)
 * 适配 doc-scorer:
 *   - 左 50% bg-ink 深灰(代替 Rive 紫色,符合 PRODUCT.md anti-ref 不要 SaaS 紫)
 *   - 右 50% 白底,wordmark "doc-scorer" 用 mono 字体 + 大字号 + 极宽字距
 *   - 表单松散度增加(input 高 56px + 大间距)
 *   - 密码可见性用文字"显示/隐藏"代替眼睛 icon
 *   - 加 "忘记密码?" 占位链接(toast 提示联系管理员)
 *
 * Rive 状态机(来源 https://rive.app/marketplace/27152-51162-/ 快乐猩猪):
 *   - status: 0=默认 / 1=focus / 2=密码可见
 *   - correct: trigger,登录成功
 *   - wrong:   trigger,登录失败 + 表单 shake
 *   - display: bool,密码可见性同步
 *   - mouseX / mouseY: number,角色眼睛跟随光标
 *
 * 署名:用户决定不在 UI 显示,但保留 HTML 注释(CC BY 4.0 接受 source-level
 * attribution,见本文件顶部 + page.tsx 里的注释)。
 */

import * as React from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useRive, useStateMachineInput } from "@rive-app/react-canvas";
import { Button, FloatingLabelInput, useToast } from "@/components/ui";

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
  const toast = useToast();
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
  const mouseXInput = useStateMachineInput(rive, STATE_MACHINE_NAME, "mouseX");
  const mouseYInput = useStateMachineInput(rive, STATE_MACHINE_NAME, "mouseY");

  // Rive container ref:用来把 viewport 坐标转换为 canvas 本地坐标
  // (Rive 状态机的 mouseX/mouseY 期望 0-canvas_width 范围,不是 viewport 全局)
  const riveContainerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (displayInput) displayInput.value = showPassword;
    if (statusInput) statusInput.value = showPassword ? 2 : 1;
  }, [showPassword, displayInput, statusInput]);

  React.useEffect(() => {
    if (!mouseXInput || !mouseYInput) return;
    const handler = (e: MouseEvent) => {
      const el = riveContainerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      // offset 相对 Rive canvas 左上角:鼠标在 canvas 外时为 negative 或 > width,
      // Rive 状态机自己处理 clamp(角色眼睛朝向最远)
      mouseXInput.value = e.clientX - rect.left;
      mouseYInput.value = e.clientY - rect.top;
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
      if (correctTrigger) correctTrigger.fire();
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
      {/* 左 50%:浅灰背景 + Rive 插画
          注:Rive .riv artboard 自带浅灰矩形背景,外层用 bg-surface-2 跟它一致,
          避免"深-浅-深"夹心黑边(用户反馈) */}
      <aside
        className="hidden lg:flex lg:w-1/2 items-center justify-center bg-surface-2 relative overflow-hidden"
        aria-hidden="true"
      >
        <div ref={riveContainerRef} className="w-full max-w-2xl aspect-square">
          <RiveComponent className="w-full h-full" />
        </div>
      </aside>

      {/* 右 50%:wordmark + 表单 */}
      <section className="flex-1 lg:w-1/2 flex flex-col items-center justify-center px-8 py-12 relative">
        <div
          className={[
            "w-full max-w-sm",
            shaking && "animate-shake",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {/* Wordmark "doc-scorer" — 大字号 + 极宽字距(R I V E 同款工业感) */}
          <header className="mb-12 text-center">
            <h1
              className="font-mono text-4xl font-medium text-ink tracking-[0.2em] select-none"
              aria-label="doc-scorer"
            >
              doc-scorer
            </h1>
            <p className="mt-4 text-sm text-ink-mute">售前文档预审 · 登录</p>
          </header>

          <form onSubmit={onSubmit} noValidate className="space-y-5">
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
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-mute hover:text-ink transition-colors duration-150 ease-out-quart"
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

            {/* Forgot password 占位(P5 之前没真重置流程) */}
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() =>
                  toast.show("请联系管理员重置密码(P5 上线后会有自助流程)", "info")
                }
                className="text-xs text-ink-mute hover:text-ink-soft transition-colors duration-150 ease-out-quart"
              >
                忘记密码?
              </button>
            </div>
          </form>

          <p className="mt-12 text-xs text-ink-mute text-center">
            首次登录请联系管理员开通账号
          </p>
        </div>

        {/*
          Animation by 快乐猩猪 · CC BY 4.0
          Source: https://rive.app/marketplace/27152-51162-/
          License acknowledged in source per CC BY 4.0 attribution requirement.
          Visible footer attribution intentionally omitted by project owner.
        */}
      </section>
    </main>
  );
}

/* ---------------- Eye icons(自写 SVG,无 icon 库) ---------------- */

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
