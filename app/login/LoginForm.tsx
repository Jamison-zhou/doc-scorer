"use client";

/**
 * LoginForm —— /login 页(P4 W2 v3:抛弃 Rive,改 React + SVG 角色)
 * ====================================================================
 *
 * 灵感参考 marker964/animated-characters-login-page(MIT-style 公开仓库,
 * 算法/思路参考,代码完全重写)。
 *
 * 为何不用 Rive(再次):
 *   - .riv 文件内部 mouseX/mouseY input 没真接到瞳孔骨骼(无论传什么坐标
 *     都不跟随,试过 viewport 全局 / canvas-relative / native offsetX/Y 三种
 *     坐标系,皆失败)
 *   - 改用纯 React + SVG-style div:CSS transform translate 移动瞳孔,
 *     100% 可控 work
 *   - 删 @rive-app/react-canvas 依赖 + 删 public/riv/*.riv,项目更轻
 *
 * 角色配色(沿用 Rive 视觉,4 个几何形):
 *   - 紫 #6C3FF5 矩形(高,左)
 *   - 黑 #2D2D2D 矩形(中)
 *   - 橙 #FF9B6B 半圆(挡前)
 *   - 黄 #E8D754 半圆(右,带嘴)
 *   注:PRODUCT.md anti-ref"紫色渐变",这里是"纯紫色块"(非渐变)+ 多色
 *      Memphis design 感,跟 SaaS 套壳的"紫渐变"性质不同。如视觉上仍觉得
 *      撞 anti-ref,可全替换为黑/灰阶(留待用户拍板)。
 *
 * 鼠标跟随算法(每只眼/瞳孔):
 *   1. window mousemove → setMouse({x, y}) state
 *   2. 每只眼 div ref → getBoundingClientRect 拿中心
 *   3. dx = mouseX - centerX,dy 同
 *   4. dist = min(sqrt(dx² + dy²), maxDistance)  # clamp 在眼眶内
 *   5. angle = atan2(dy, dx)
 *   6. transform: translate(cos(angle)*dist, sin(angle)*dist)
 *   7. transition 200ms ease-out 平滑
 */

import * as React from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, FloatingLabelInput, useToast } from "@/components/ui";

const LOCKED_PREFIX = "ACCOUNT_LOCKED:";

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

  // 鼠标位置共享给角色组
  const [mouse, setMouse] = React.useState({ x: 0, y: 0 });
  React.useEffect(() => {
    const handler = (e: MouseEvent) => setMouse({ x: e.clientX, y: e.clientY });
    window.addEventListener("mousemove", handler);
    return () => window.removeEventListener("mousemove", handler);
  }, []);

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
      if (!res || res.error) {
        setError(mapError(res?.error ?? "登录请求失败,请重试。"));
        triggerShake();
        return;
      }
      router.push(callbackUrl);
      router.refresh();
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
      {/* 左 50%:浅灰背景 + 4 个 SVG 角色(鼠标跟随) */}
      <aside
        className="hidden lg:flex lg:w-1/2 items-center justify-center bg-surface-2 relative overflow-hidden"
        aria-hidden="true"
      >
        <AnimatedCharacters mouseX={mouse.x} mouseY={mouse.y} />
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
          <header className="mb-12 text-center">
            <h1
              className="font-display text-5xl font-medium text-ink tracking-tight select-none"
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
            />

            <div className="relative">
              <FloatingLabelInput
                label="密码"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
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
      </section>
    </main>
  );
}

/* ====================================================================== *
 * AnimatedCharacters —— 4 个几何角色 + 眼睛跟随
 * ====================================================================== */

interface CharProps {
  mouseX: number;
  mouseY: number;
}

function AnimatedCharacters({ mouseX, mouseY }: CharProps) {
  const purpleRef = React.useRef<HTMLDivElement>(null);
  const blackRef = React.useRef<HTMLDivElement>(null);
  const orangeRef = React.useRef<HTMLDivElement>(null);
  const yellowRef = React.useRef<HTMLDivElement>(null);

  // 计算每个角色 face/body 偏移(基于鼠标相对角色中心)
  function calc(ref: React.RefObject<HTMLDivElement>) {
    if (!ref.current) return { faceX: 0, faceY: 0, bodySkew: 0 };
    const rect = ref.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 3;
    const dx = mouseX - cx;
    const dy = mouseY - cy;
    return {
      faceX: Math.max(-15, Math.min(15, dx / 20)),
      faceY: Math.max(-10, Math.min(10, dy / 30)),
      bodySkew: Math.max(-6, Math.min(6, -dx / 120)),
    };
  }

  const purple = calc(purpleRef);
  const black = calc(blackRef);
  const orange = calc(orangeRef);
  const yellow = calc(yellowRef);

  const transitionAll = "all 700ms cubic-bezier(0.4, 0, 0.2, 1)";

  return (
    <div className="relative" style={{ width: 550, height: 420 }}>
      {/* 紫色 */}
      <div
        ref={purpleRef}
        className="absolute"
        style={{
          bottom: 0,
          left: 70,
          width: 180,
          height: 400,
          backgroundColor: "#6C3FF5",
          borderRadius: "10px 10px 0 0",
          zIndex: 1,
          transform: `skewX(${purple.bodySkew}deg)`,
          transformOrigin: "bottom center",
          transition: transitionAll,
        }}
      >
        <div
          className="absolute flex"
          style={{
            gap: 32,
            left: 45 + purple.faceX,
            top: 40 + purple.faceY,
            transition: transitionAll,
          }}
        >
          <Eye size={18} pupilSize={7} maxDistance={5} mouseX={mouseX} mouseY={mouseY} hasSocket />
          <Eye size={18} pupilSize={7} maxDistance={5} mouseX={mouseX} mouseY={mouseY} hasSocket />
        </div>
      </div>

      {/* 黑色 */}
      <div
        ref={blackRef}
        className="absolute"
        style={{
          bottom: 0,
          left: 240,
          width: 120,
          height: 310,
          backgroundColor: "#2D2D2D",
          borderRadius: "8px 8px 0 0",
          zIndex: 2,
          transform: `skewX(${black.bodySkew}deg)`,
          transformOrigin: "bottom center",
          transition: transitionAll,
        }}
      >
        <div
          className="absolute flex"
          style={{
            gap: 24,
            left: 26 + black.faceX,
            top: 32 + black.faceY,
            transition: transitionAll,
          }}
        >
          <Eye size={16} pupilSize={6} maxDistance={4} mouseX={mouseX} mouseY={mouseY} hasSocket />
          <Eye size={16} pupilSize={6} maxDistance={4} mouseX={mouseX} mouseY={mouseY} hasSocket />
        </div>
      </div>

      {/* 橙色(挡前) */}
      <div
        ref={orangeRef}
        className="absolute"
        style={{
          bottom: 0,
          left: 0,
          width: 240,
          height: 200,
          backgroundColor: "#FF9B6B",
          borderRadius: "120px 120px 0 0",
          zIndex: 3,
          transform: `skewX(${orange.bodySkew}deg)`,
          transformOrigin: "bottom center",
          transition: transitionAll,
        }}
      >
        <div
          className="absolute flex"
          style={{
            gap: 32,
            left: 82 + orange.faceX,
            top: 90 + orange.faceY,
            transition: "all 200ms cubic-bezier(0.4, 0, 0.2, 1)",
          }}
        >
          <Eye size={12} pupilSize={12} maxDistance={5} mouseX={mouseX} mouseY={mouseY} />
          <Eye size={12} pupilSize={12} maxDistance={5} mouseX={mouseX} mouseY={mouseY} />
        </div>
      </div>

      {/* 黄色(右) */}
      <div
        ref={yellowRef}
        className="absolute"
        style={{
          bottom: 0,
          left: 310,
          width: 140,
          height: 230,
          backgroundColor: "#E8D754",
          borderRadius: "70px 70px 0 0",
          zIndex: 4,
          transform: `skewX(${yellow.bodySkew}deg)`,
          transformOrigin: "bottom center",
          transition: transitionAll,
        }}
      >
        <div
          className="absolute flex"
          style={{
            gap: 24,
            left: 52 + yellow.faceX,
            top: 40 + yellow.faceY,
            transition: "all 200ms cubic-bezier(0.4, 0, 0.2, 1)",
          }}
        >
          <Eye size={12} pupilSize={12} maxDistance={5} mouseX={mouseX} mouseY={mouseY} />
          <Eye size={12} pupilSize={12} maxDistance={5} mouseX={mouseX} mouseY={mouseY} />
        </div>
        {/* 嘴 */}
        <div
          className="absolute"
          style={{
            width: 80,
            height: 4,
            backgroundColor: "#2D2D2D",
            borderRadius: 9999,
            left: 40 + yellow.faceX,
            top: 88 + yellow.faceY,
            transition: "all 200ms cubic-bezier(0.4, 0, 0.2, 1)",
          }}
        />
      </div>
    </div>
  );
}

/* ====================================================================== *
 * Eye —— 眼睛(可选眼眶 + 瞳孔跟随鼠标)
 * ====================================================================== */

interface EyeProps {
  size: number;
  pupilSize: number;
  maxDistance: number;
  mouseX: number;
  mouseY: number;
  hasSocket?: boolean;
}

function Eye({ size, pupilSize, maxDistance, mouseX, mouseY, hasSocket }: EyeProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [pos, setPos] = React.useState({ x: 0, y: 0 });

  React.useLayoutEffect(() => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = mouseX - cx;
    const dy = mouseY - cy;
    const dist = Math.min(Math.sqrt(dx * dx + dy * dy), maxDistance);
    const angle = Math.atan2(dy, dx);
    setPos({
      x: dist === 0 ? 0 : Math.cos(angle) * dist,
      y: dist === 0 ? 0 : Math.sin(angle) * dist,
    });
  }, [mouseX, mouseY, maxDistance]);

  if (hasSocket) {
    // 有眼眶:白底圆 + 内部黑瞳孔
    return (
      <div
        ref={ref}
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          backgroundColor: "white",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: pupilSize,
            height: pupilSize,
            borderRadius: "50%",
            backgroundColor: "#2D2D2D",
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))`,
            transition: "transform 200ms ease-out",
          }}
        />
      </div>
    );
  }

  // 无眼眶:纯黑瞳孔(橙/黄角色用)
  return (
    <div
      ref={ref}
      style={{
        width: pupilSize,
        height: pupilSize,
        borderRadius: "50%",
        backgroundColor: "#2D2D2D",
        transform: `translate(${pos.x}px, ${pos.y}px)`,
        transition: "transform 200ms ease-out",
      }}
    />
  );
}

/* ---------------- Eye icons(密码可见性切换) ---------------- */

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
