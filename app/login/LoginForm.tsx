"use client";

/**
 * LoginForm —— /login 页(P4 W2 v6:1:1 复刻 careercompass)
 * ============================================================
 * 参考:https://github.com/arsh342/careercompass src/app/(auth)/login/page.tsx
 *      + src/components/ui/animated-characters.tsx
 *
 * 1:1 移植:
 *   - 4 角色精确尺寸/颜色/位置/borderRadius/zIndex
 *   - Pupil + EyeBall 组件(每个自带 mousemove listener,blink 时高度 2px 折叠)
 *   - 状态:isPurpleBlinking / isBlackBlinking(每 3-7s 随机眨眼 150ms)
 *           isLookingAtEachOther(isTyping 时紫黑互望 800ms)
 *           isPurplePeeking(showPassword + 有密码,2-5s 间隔偷看 800ms)
 *   - 紫色身高:isTyping 或 isHidingPassword 时 440px,否则 400px
 *   - 黑色 isLookingAtEachOther 时 skewX 1.5x + 10 + translateX 20
 *   - showPassword + 有密码:紫色背身 / 紫黑闭眼/转向 / 橙黄看左 / 黄嘴位置变
 *   - 灰色渐变背景 + blur 装饰球 + grid 网格
 *
 * 项目偏离(必要):
 *   - Firebase Auth → NextAuth signIn("credentials")
 *   - shadcn ui → 纯 Tailwind 自写(brief 不引 UI 库)
 *   - InteractiveHoverButton → 简化为 W1 风格 Button
 *   - 英文 "Welcome back!" → 中文(PRODUCT.md)
 *   - "Log in with Google" → 砍(P3 spec 不接 OAuth)
 *   - postimg.cc logo → wordmark "doc-scorer"
 *   - "Sign Up" → 中文 + link 到 /register(占位页)
 *   - Forget password → /reset-password(占位页)
 *   - 业务错误处理保留 P3 LOCKED_PREFIX 解析
 */

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { signIn } from "next-auth/react";

const LOCKED_PREFIX = "ACCOUNT_LOCKED:";

function formatLockoutMessage(raw: string): string {
  const ms = Number.parseInt(raw.slice(LOCKED_PREFIX.length), 10);
  if (!Number.isFinite(ms) || ms <= 0) return "账号已锁定,请稍后再试,或联系管理员。";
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

const loginSchema = z.object({
  email: z.string().email({ message: "请输入有效的邮箱地址。" }),
  password: z.string().min(6, { message: "密码至少 6 位。" }),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = params.get("callbackUrl") ?? "/";

  const [showPassword, setShowPassword] = React.useState(false);
  const [isTyping, setIsTyping] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState("");

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const password = form.watch("password");

  const onSubmit = async (values: LoginFormValues) => {
    setIsLoading(true);
    setError("");
    try {
      const res = await signIn("credentials", {
        email: values.email.trim().toLowerCase(),
        password: values.password,
        redirect: false,
        callbackUrl,
      });
      if (!res || res.error) {
        setError(mapError(res?.error ?? "登录请求失败,请重试。"));
        return;
      }
      router.push(callbackUrl);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "网络异常,请重试");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen max-h-screen overflow-hidden grid lg:grid-cols-2">
      {/* 左侧:灰色渐变 + 角色 + 装饰 */}
      <div className="relative hidden lg:flex flex-col justify-between bg-gradient-to-br from-gray-400 via-gray-500 to-gray-600 p-12 text-white">
        {/* 顶部 wordmark */}
        <div className="relative z-20">
          <Link
            href="/"
            className="font-display text-xl font-semibold tracking-tight select-none hover:opacity-80 transition-opacity duration-150 ease-out"
          >
            doc-scorer
          </Link>
        </div>

        {/* 中部角色 */}
        <div className="relative z-20 flex items-end justify-center h-[500px]">
          <AnimatedCharacters
            isTyping={isTyping}
            showPassword={showPassword}
            passwordLength={password.length}
          />
        </div>

        {/* 底部链接 */}
        <div className="relative z-20 flex items-center gap-6 text-sm text-white/70">
          <Link href="/privacy" className="hover:text-white transition-colors duration-150 ease-out">
            隐私政策
          </Link>
          <Link href="/terms" className="hover:text-white transition-colors duration-150 ease-out">
            服务条款
          </Link>
        </div>

        {/* 装饰元素:网格 + blur 球 */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)",
            backgroundSize: "20px 20px",
          }}
        />
        <div className="absolute top-1/4 right-1/4 w-64 h-64 bg-gray-400/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-1/4 left-1/4 w-96 h-96 bg-gray-300/20 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* 右侧:登录表单 */}
      <div className="flex items-center justify-center p-8 bg-surface">
        <div className="w-full max-w-[420px]">
          {/* 移动端 wordmark(lg- 隐藏) */}
          <div className="lg:hidden flex items-center justify-center text-lg font-semibold mb-12">
            <span className="font-display text-2xl tracking-tight">doc-scorer</span>
          </div>

          {/* 标题 */}
          <div className="text-center mb-10">
            <h1 className="text-3xl font-bold tracking-tight text-ink mb-2">欢迎回来!</h1>
            <p className="text-sm text-ink-mute">售前文档预审 · 请输入账号信息</p>
          </div>

          {/* 表单 */}
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
            {/* Email */}
            <div className="space-y-2">
              <label htmlFor="email" className="text-sm font-medium text-ink">
                邮箱
              </label>
              <input
                id="email"
                type="email"
                placeholder="you@example.com"
                autoComplete="off"
                {...form.register("email")}
                onFocus={() => setIsTyping(true)}
                onBlur={() => setIsTyping(false)}
                className="w-full h-12 px-3 rounded-md bg-surface text-ink text-sm border border-rule focus:border-ink focus:outline-none transition-colors duration-150 ease-out placeholder:text-ink-mute"
              />
              {form.formState.errors.email && (
                <p className="text-sm text-bad font-medium" role="alert">
                  {form.formState.errors.email.message}
                </p>
              )}
            </div>

            {/* Password */}
            <div className="space-y-2">
              <label htmlFor="password" className="text-sm font-medium text-ink">
                密码
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  {...form.register("password")}
                  className="w-full h-12 pl-3 pr-10 rounded-md bg-surface text-ink text-sm border border-rule focus:border-ink focus:outline-none transition-colors duration-150 ease-out placeholder:text-ink-mute"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "隐藏密码" : "显示密码"}
                  aria-pressed={showPassword}
                  tabIndex={-1}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-mute hover:text-ink transition-colors duration-150 ease-out"
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
              {form.formState.errors.password && (
                <p className="text-sm text-bad font-medium" role="alert">
                  {form.formState.errors.password.message}
                </p>
              )}
            </div>

            {/* Remember + Forget */}
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-sm text-ink-soft cursor-pointer select-none">
                <input
                  id="remember"
                  type="checkbox"
                  defaultChecked
                  className="w-4 h-4 rounded border-rule accent-ink"
                />
                30 天内记住我
              </label>
              <Link
                href="/reset-password"
                className="text-sm text-ink hover:underline font-medium"
              >
                忘记密码?
              </Link>
            </div>

            {/* 登录失败错误 */}
            {error && (
              <div className="p-3 text-sm text-bad bg-bad/5 border border-bad/30 rounded-lg" role="alert">
                {error}
              </div>
            )}

            {/* 登录按钮 */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-12 rounded-full font-medium tracking-tight bg-ink text-surface hover:bg-ink-soft active:bg-ink/95 disabled:bg-ink-faint disabled:cursor-wait transition-colors duration-150 ease-out inline-flex items-center justify-center gap-2"
            >
              {isLoading ? "登录中..." : "登录"}
            </button>
          </form>

          {/* 注册链接 */}
          <div className="text-center text-sm text-ink-mute mt-8">
            还没有账号?{" "}
            <Link href="/register" className="text-ink font-medium hover:underline">
              立即注册
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ====================================================================== *
 * Pupil —— 纯瞳孔(无眼眶,跟随鼠标) — 1:1 careercompass
 * ====================================================================== */

interface PupilProps {
  size?: number;
  maxDistance?: number;
  pupilColor?: string;
  forceLookX?: number;
  forceLookY?: number;
}

function Pupil({
  size = 12,
  maxDistance = 5,
  pupilColor = "black",
  forceLookX,
  forceLookY,
}: PupilProps) {
  const [mouseX, setMouseX] = React.useState(0);
  const [mouseY, setMouseY] = React.useState(0);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handler = (e: MouseEvent) => {
      setMouseX(e.clientX);
      setMouseY(e.clientY);
    };
    window.addEventListener("mousemove", handler);
    return () => window.removeEventListener("mousemove", handler);
  }, []);

  const calc = () => {
    if (!ref.current) return { x: 0, y: 0 };
    if (forceLookX !== undefined && forceLookY !== undefined) {
      return { x: forceLookX, y: forceLookY };
    }
    const rect = ref.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = mouseX - cx;
    const dy = mouseY - cy;
    const dist = Math.min(Math.sqrt(dx * dx + dy * dy), maxDistance);
    const angle = Math.atan2(dy, dx);
    return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist };
  };

  const pos = calc();

  return (
    <div
      ref={ref}
      className="rounded-full"
      style={{
        width: size,
        height: size,
        backgroundColor: pupilColor,
        transform: `translate(${pos.x}px, ${pos.y}px)`,
        transition: "transform 0.1s ease-out",
      }}
    />
  );
}

/* ====================================================================== *
 * EyeBall —— 眼眶 + 瞳孔 + blink — 1:1 careercompass
 * ====================================================================== */

interface EyeBallProps {
  size?: number;
  pupilSize?: number;
  maxDistance?: number;
  eyeColor?: string;
  pupilColor?: string;
  isBlinking?: boolean;
  forceLookX?: number;
  forceLookY?: number;
}

function EyeBall({
  size = 48,
  pupilSize = 16,
  maxDistance = 10,
  eyeColor = "white",
  pupilColor = "black",
  isBlinking = false,
  forceLookX,
  forceLookY,
}: EyeBallProps) {
  const [mouseX, setMouseX] = React.useState(0);
  const [mouseY, setMouseY] = React.useState(0);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handler = (e: MouseEvent) => {
      setMouseX(e.clientX);
      setMouseY(e.clientY);
    };
    window.addEventListener("mousemove", handler);
    return () => window.removeEventListener("mousemove", handler);
  }, []);

  const calc = () => {
    if (!ref.current) return { x: 0, y: 0 };
    if (forceLookX !== undefined && forceLookY !== undefined) {
      return { x: forceLookX, y: forceLookY };
    }
    const rect = ref.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = mouseX - cx;
    const dy = mouseY - cy;
    const dist = Math.min(Math.sqrt(dx * dx + dy * dy), maxDistance);
    const angle = Math.atan2(dy, dx);
    return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist };
  };

  const pos = calc();

  return (
    <div
      ref={ref}
      className="rounded-full flex items-center justify-center transition-all duration-150"
      style={{
        width: size,
        height: isBlinking ? 2 : size,
        backgroundColor: eyeColor,
        overflow: "hidden",
      }}
    >
      {!isBlinking && (
        <div
          className="rounded-full"
          style={{
            width: pupilSize,
            height: pupilSize,
            backgroundColor: pupilColor,
            transform: `translate(${pos.x}px, ${pos.y}px)`,
            transition: "transform 0.1s ease-out",
          }}
        />
      )}
    </div>
  );
}

/* ====================================================================== *
 * AnimatedCharacters —— 1:1 careercompass(状态机 + 4 角色)
 * ====================================================================== */

interface AnimatedCharactersProps {
  isTyping?: boolean;
  showPassword?: boolean;
  passwordLength?: number;
}

function AnimatedCharacters({
  isTyping = false,
  showPassword = false,
  passwordLength = 0,
}: AnimatedCharactersProps) {
  const [mouseX, setMouseX] = React.useState(0);
  const [mouseY, setMouseY] = React.useState(0);
  const [isPurpleBlinking, setIsPurpleBlinking] = React.useState(false);
  const [isBlackBlinking, setIsBlackBlinking] = React.useState(false);
  const [isLookingAtEachOther, setIsLookingAtEachOther] = React.useState(false);
  const [isPurplePeeking, setIsPurplePeeking] = React.useState(false);
  const purpleRef = React.useRef<HTMLDivElement>(null);
  const blackRef = React.useRef<HTMLDivElement>(null);
  const yellowRef = React.useRef<HTMLDivElement>(null);
  const orangeRef = React.useRef<HTMLDivElement>(null);

  // 鼠标共享(用于 face/body 偏移计算)
  React.useEffect(() => {
    const handler = (e: MouseEvent) => {
      setMouseX(e.clientX);
      setMouseY(e.clientY);
    };
    window.addEventListener("mousemove", handler);
    return () => window.removeEventListener("mousemove", handler);
  }, []);

  // 紫色随机眨眼 (3-7s 间隔,150ms 持续)
  React.useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timeoutId = setTimeout(() => {
        setIsPurpleBlinking(true);
        setTimeout(() => {
          setIsPurpleBlinking(false);
          schedule();
        }, 150);
      }, Math.random() * 4000 + 3000);
    };
    schedule();
    return () => clearTimeout(timeoutId);
  }, []);

  // 黑色随机眨眼
  React.useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timeoutId = setTimeout(() => {
        setIsBlackBlinking(true);
        setTimeout(() => {
          setIsBlackBlinking(false);
          schedule();
        }, 150);
      }, Math.random() * 4000 + 3000);
    };
    schedule();
    return () => clearTimeout(timeoutId);
  }, []);

  // isTyping 时紫黑互望 800ms
  React.useEffect(() => {
    if (isTyping) {
      setIsLookingAtEachOther(true);
      const t = setTimeout(() => setIsLookingAtEachOther(false), 800);
      return () => clearTimeout(t);
    } else {
      setIsLookingAtEachOther(false);
    }
  }, [isTyping]);

  // 显示密码 + 有内容时 → 紫色周期性偷看(2-5s 间隔,800ms 持续)
  React.useEffect(() => {
    if (passwordLength > 0 && showPassword) {
      const t = setTimeout(() => {
        setIsPurplePeeking(true);
        setTimeout(() => setIsPurplePeeking(false), 800);
      }, Math.random() * 3000 + 2000);
      return () => clearTimeout(t);
    } else {
      setIsPurplePeeking(false);
    }
  }, [passwordLength, showPassword, isPurplePeeking]);

  // face/body 偏移计算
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

  const purplePos = calc(purpleRef);
  const blackPos = calc(blackRef);
  const yellowPos = calc(yellowRef);
  const orangePos = calc(orangeRef);

  const isHidingPassword = passwordLength > 0 && !showPassword;

  return (
    <div className="relative" style={{ width: 550, height: 400 }}>
      {/* 紫色 ④ */}
      <div
        ref={purpleRef}
        className="absolute bottom-0 transition-all duration-700 ease-in-out"
        style={{
          left: 70,
          width: 180,
          height: isTyping || isHidingPassword ? 440 : 400,
          backgroundColor: "#6C3FF5",
          borderRadius: "10px 10px 0 0",
          zIndex: 1,
          transform:
            passwordLength > 0 && showPassword
              ? "skewX(0deg)"
              : isTyping || isHidingPassword
                ? `skewX(${purplePos.bodySkew - 12}deg) translateX(40px)`
                : `skewX(${purplePos.bodySkew}deg)`,
          transformOrigin: "bottom center",
        }}
      >
        <div
          className="absolute flex transition-all duration-700 ease-in-out"
          style={{
            gap: 32,
            left:
              passwordLength > 0 && showPassword
                ? 20
                : isLookingAtEachOther
                  ? 55
                  : 45 + purplePos.faceX,
            top:
              passwordLength > 0 && showPassword
                ? 35
                : isLookingAtEachOther
                  ? 65
                  : 40 + purplePos.faceY,
          }}
        >
          <EyeBall
            size={18}
            pupilSize={7}
            maxDistance={5}
            eyeColor="white"
            pupilColor="#2D2D2D"
            isBlinking={isPurpleBlinking}
            forceLookX={
              passwordLength > 0 && showPassword
                ? isPurplePeeking
                  ? 4
                  : -4
                : isLookingAtEachOther
                  ? 3
                  : undefined
            }
            forceLookY={
              passwordLength > 0 && showPassword
                ? isPurplePeeking
                  ? 5
                  : -4
                : isLookingAtEachOther
                  ? 4
                  : undefined
            }
          />
          <EyeBall
            size={18}
            pupilSize={7}
            maxDistance={5}
            eyeColor="white"
            pupilColor="#2D2D2D"
            isBlinking={isPurpleBlinking}
            forceLookX={
              passwordLength > 0 && showPassword
                ? isPurplePeeking
                  ? 4
                  : -4
                : isLookingAtEachOther
                  ? 3
                  : undefined
            }
            forceLookY={
              passwordLength > 0 && showPassword
                ? isPurplePeeking
                  ? 5
                  : -4
                : isLookingAtEachOther
                  ? 4
                  : undefined
            }
          />
        </div>
      </div>

      {/* 黑色 ③ */}
      <div
        ref={blackRef}
        className="absolute bottom-0 transition-all duration-700 ease-in-out"
        style={{
          left: 240,
          width: 120,
          height: 310,
          backgroundColor: "#2D2D2D",
          borderRadius: "8px 8px 0 0",
          zIndex: 2,
          transform:
            passwordLength > 0 && showPassword
              ? "skewX(0deg)"
              : isLookingAtEachOther
                ? `skewX(${blackPos.bodySkew * 1.5 + 10}deg) translateX(20px)`
                : isTyping || isHidingPassword
                  ? `skewX(${blackPos.bodySkew * 1.5}deg)`
                  : `skewX(${blackPos.bodySkew}deg)`,
          transformOrigin: "bottom center",
        }}
      >
        <div
          className="absolute flex transition-all duration-700 ease-in-out"
          style={{
            gap: 24,
            left:
              passwordLength > 0 && showPassword
                ? 10
                : isLookingAtEachOther
                  ? 32
                  : 26 + blackPos.faceX,
            top:
              passwordLength > 0 && showPassword
                ? 28
                : isLookingAtEachOther
                  ? 12
                  : 32 + blackPos.faceY,
          }}
        >
          <EyeBall
            size={16}
            pupilSize={6}
            maxDistance={4}
            eyeColor="white"
            pupilColor="#2D2D2D"
            isBlinking={isBlackBlinking}
            forceLookX={
              passwordLength > 0 && showPassword ? -4 : isLookingAtEachOther ? 0 : undefined
            }
            forceLookY={
              passwordLength > 0 && showPassword ? -4 : isLookingAtEachOther ? -4 : undefined
            }
          />
          <EyeBall
            size={16}
            pupilSize={6}
            maxDistance={4}
            eyeColor="white"
            pupilColor="#2D2D2D"
            isBlinking={isBlackBlinking}
            forceLookX={
              passwordLength > 0 && showPassword ? -4 : isLookingAtEachOther ? 0 : undefined
            }
            forceLookY={
              passwordLength > 0 && showPassword ? -4 : isLookingAtEachOther ? -4 : undefined
            }
          />
        </div>
      </div>

      {/* 橙色 ① */}
      <div
        ref={orangeRef}
        className="absolute bottom-0 transition-all duration-700 ease-in-out"
        style={{
          left: 0,
          width: 240,
          height: 200,
          backgroundColor: "#FF9B6B",
          borderRadius: "120px 120px 0 0",
          zIndex: 3,
          transform:
            passwordLength > 0 && showPassword
              ? "skewX(0deg)"
              : `skewX(${orangePos.bodySkew}deg)`,
          transformOrigin: "bottom center",
        }}
      >
        <div
          className="absolute flex transition-all duration-200 ease-out"
          style={{
            gap: 32,
            left: passwordLength > 0 && showPassword ? 50 : 82 + orangePos.faceX,
            top: passwordLength > 0 && showPassword ? 85 : 90 + orangePos.faceY,
          }}
        >
          <Pupil
            size={12}
            maxDistance={5}
            pupilColor="#2D2D2D"
            forceLookX={passwordLength > 0 && showPassword ? -5 : undefined}
            forceLookY={passwordLength > 0 && showPassword ? -4 : undefined}
          />
          <Pupil
            size={12}
            maxDistance={5}
            pupilColor="#2D2D2D"
            forceLookX={passwordLength > 0 && showPassword ? -5 : undefined}
            forceLookY={passwordLength > 0 && showPassword ? -4 : undefined}
          />
        </div>
      </div>

      {/* 黄色 ② */}
      <div
        ref={yellowRef}
        className="absolute bottom-0 transition-all duration-700 ease-in-out"
        style={{
          left: 310,
          width: 140,
          height: 230,
          backgroundColor: "#E8D754",
          borderRadius: "70px 70px 0 0",
          zIndex: 4,
          transform:
            passwordLength > 0 && showPassword
              ? "skewX(0deg)"
              : `skewX(${yellowPos.bodySkew}deg)`,
          transformOrigin: "bottom center",
        }}
      >
        <div
          className="absolute flex transition-all duration-200 ease-out"
          style={{
            gap: 24,
            left: passwordLength > 0 && showPassword ? 20 : 52 + yellowPos.faceX,
            top: passwordLength > 0 && showPassword ? 35 : 40 + yellowPos.faceY,
          }}
        >
          <Pupil
            size={12}
            maxDistance={5}
            pupilColor="#2D2D2D"
            forceLookX={passwordLength > 0 && showPassword ? -5 : undefined}
            forceLookY={passwordLength > 0 && showPassword ? -4 : undefined}
          />
          <Pupil
            size={12}
            maxDistance={5}
            pupilColor="#2D2D2D"
            forceLookX={passwordLength > 0 && showPassword ? -5 : undefined}
            forceLookY={passwordLength > 0 && showPassword ? -4 : undefined}
          />
        </div>
        {/* 黄色嘴(直线) */}
        <div
          className="absolute rounded-full transition-all duration-200 ease-out"
          style={{
            width: 80,
            height: 4,
            backgroundColor: "#2D2D2D",
            left: passwordLength > 0 && showPassword ? 10 : 40 + yellowPos.faceX,
            top: passwordLength > 0 && showPassword ? 88 : 88 + yellowPos.faceY,
          }}
        />
      </div>
    </div>
  );
}

/* ---------------- Eye icons (密码可见性) ---------------- */

function EyeIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.5 0-10-7-10-7a18.45 18.45 0 0 1 4.06-5.06" />
      <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c6.5 0 10 7 10 7a18.45 18.45 0 0 1-2.16 3.19" />
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <line x1="2" y1="2" x2="22" y2="22" />
    </svg>
  );
}
