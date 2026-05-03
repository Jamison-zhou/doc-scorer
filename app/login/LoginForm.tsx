"use client";

/**
 * LoginForm —— /login 页(P4 W2 v5:严格按 .scratch/login-page-spec.md 实现)
 * ===========================================================================
 *
 * 状态机(8 个状态 spec §三):
 *   0 加载等待:全屏紫色 splash + 2 白点呼吸
 *   1 入场动画:角色从顶部依次掉落 + 弹跳
 *   2 待机:鼠标跟随
 *   3 Email focus:4 角色集体朝右探头
 *   4 Password focus:同 3 + 视线下移
 *   5 提交中:角色紧张正视
 *   6 失败:每角色不同(spec §六表):黄角色嘴下垂耷拉 / 黑低头 / 紫下沉 / 橙不变
 *   7 显示密码:黑捂眼 / 黄捂眼 / 紫背身 / 橙不变
 *   8 成功:跳跃
 *
 * 偏离 spec(技术栈 + PRODUCT.md):
 *   - Vue 3 → React 18(项目栈)
 *   - 英文文案 → 中文(PRODUCT.md 中文用户)
 *   - 砍 Google OAuth + Sign Up(P3 spec 不接 OAuth + 管理端建用户)
 *   - + 图标 → wordmark "doc-scorer"(没 logo 概念)
 *   - Remember 30 days checkbox UI 保留 + 功能 stub(P5 实现真 session 长度控制)
 *
 * 字段同 spec:Email / Password / Remember / Forget password? / Log In
 * 输入框:下划线样式(spec §一,label 在上)
 */

import * as React from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";

const LOCKED_PREFIX = "ACCOUNT_LOCKED:";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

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

/** 总状态机 phase */
type Phase =
  | "loading"   // 0 splash
  | "intro"     // 1 入场动画
  | "idle"      // 2 待机
  | "submitting" // 5 提交中
  | "failed"    // 6 失败
  | "success";  // 8 成功

/** Email/Password focus 子状态(可叠加 phase=idle) */
type FocusField = "email" | "password" | null;

export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = params.get("callbackUrl") ?? "/";

  /* ---------------- State ---------------- */

  const [phase, setPhase] = React.useState<Phase>("loading");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [remember, setRemember] = React.useState(true); // spec UI 保留(stub)
  const [focused, setFocused] = React.useState<FocusField>(null);
  const [emailErr, setEmailErr] = React.useState<string | null>(null);
  const [passwordErr, setPasswordErr] = React.useState<string | null>(null);
  const [globalErr, setGlobalErr] = React.useState<string | null>(null);
  const [shaking, setShaking] = React.useState(false);

  // 鼠标位置(状态 2 待机 + 任何静止状态都跟随)
  const [mouse, setMouse] = React.useState({ x: 0, y: 0 });
  React.useEffect(() => {
    const handler = (e: MouseEvent) => setMouse({ x: e.clientX, y: e.clientY });
    window.addEventListener("mousemove", handler);
    return () => window.removeEventListener("mousemove", handler);
  }, []);

  /* ---------------- 状态 0 → 1 → 2 流转 ---------------- */

  // 模拟资源加载完成 → 进入入场动画
  React.useEffect(() => {
    const t = setTimeout(() => setPhase("intro"), 600); // splash 持续 600ms
    return () => clearTimeout(t);
  }, []);

  // 入场动画结束 → 待机
  React.useEffect(() => {
    if (phase !== "intro") return;
    const t = setTimeout(() => setPhase("idle"), 900); // intro 持续 900ms (spec ~800ms)
    return () => clearTimeout(t);
  }, [phase]);

  /* ---------------- Submit ---------------- */

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEmailErr(null);
    setPasswordErr(null);
    setGlobalErr(null);

    // spec §五 表单校验
    const trimmedEmail = email.trim().toLowerCase();
    let valid = true;
    if (!trimmedEmail) {
      setEmailErr("请输入邮箱");
      valid = false;
    } else if (!EMAIL_RE.test(trimmedEmail)) {
      setEmailErr("邮箱格式不正确");
      valid = false;
    }
    if (!password) {
      setPasswordErr("请输入密码");
      valid = false;
    }
    if (!valid) {
      setPhase("failed");
      triggerShake();
      // 短暂 failed 后回 idle 让用户继续输入
      setTimeout(() => setPhase("idle"), 1500);
      return;
    }

    setPhase("submitting");
    try {
      const res = await signIn("credentials", {
        email: trimmedEmail,
        password,
        redirect: false,
        callbackUrl,
      });
      if (!res || res.error) {
        const msg = mapError(res?.error ?? "登录请求失败,请重试。");
        setGlobalErr(msg);
        setPhase("failed");
        triggerShake();
        setTimeout(() => setPhase("idle"), 1500);
        return;
      }
      setPhase("success");
      // 给成功动画一点时间(800ms)再跳转
      setTimeout(() => {
        router.push(callbackUrl);
        router.refresh();
      }, 800);
    } catch {
      setGlobalErr("网络异常,请重试");
      setPhase("failed");
      triggerShake();
      setTimeout(() => setPhase("idle"), 1500);
    }
  }

  function triggerShake() {
    setShaking(true);
    setTimeout(() => setShaking(false), 400);
  }

  /* ---------------- Render ---------------- */

  // 状态 0:全屏紫色 splash
  if (phase === "loading") {
    return <LoadingSplash />;
  }

  return (
    <main className="min-h-screen flex bg-surface">
      {/* 左 45%:浅灰 + 4 角色 */}
      <aside
        className="hidden lg:flex items-center justify-center bg-surface-2 relative overflow-hidden select-none"
        style={{ width: "45%" }}
      >
        <AnimatedCharacters
          mouseX={mouse.x}
          mouseY={mouse.y}
          phase={phase}
          focused={focused}
          showPassword={showPassword && password.length > 0}
        />
      </aside>

      {/* 右 55%:wordmark + 表单 */}
      <section className="flex-1 lg:w-[55%] flex flex-col items-center justify-center px-8 py-12 relative">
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

          <form onSubmit={onSubmit} noValidate className="space-y-6">
            <UnderlineInput
              id="email"
              label="邮箱"
              type="email"
              value={email}
              onChange={setEmail}
              onFocus={() => setFocused("email")}
              onBlur={() => setFocused(null)}
              autoComplete="email"
              autoFocus
              error={emailErr}
            />

            <UnderlineInput
              id="password"
              label="密码"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={setPassword}
              onFocus={() => setFocused("password")}
              onBlur={() => setFocused(null)}
              autoComplete="current-password"
              error={passwordErr}
              suffix={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "隐藏密码" : "显示密码"}
                  aria-pressed={showPassword}
                  className="text-ink-mute hover:text-ink transition-colors duration-150 ease-out-quart"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              }
            />

            {/* Remember + Forget */}
            <div className="flex items-center justify-between text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none text-ink-soft">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-rule accent-ink"
                />
                30 天内记住我
              </label>
              <a
                href="/reset-password"
                className="text-ink-soft hover:text-ink transition-colors duration-150 ease-out-quart"
              >
                忘记密码?
              </a>
            </div>

            {globalErr && (
              <p className="text-sm text-bad font-medium" role="alert" aria-live="polite">
                {globalErr}
              </p>
            )}

            <button
              type="submit"
              disabled={phase === "submitting"}
              className={[
                "w-full h-12 rounded-full font-medium tracking-tight",
                "bg-ink text-surface hover:bg-ink-soft active:bg-ink/95",
                "disabled:bg-ink-faint disabled:cursor-wait",
                "transition-colors duration-150 ease-out-quart",
                "inline-flex items-center justify-center gap-2",
              ].join(" ")}
            >
              {phase === "submitting" ? (
                <>
                  <ArrowCursorIcon />
                  登录中...
                </>
              ) : phase === "success" ? (
                "登录成功"
              ) : (
                "登录"
              )}
            </button>
          </form>

          <p className="mt-12 text-xs text-ink-mute text-center">
            还没有账号?{" "}
            <a
              href="/register"
              className="text-ink font-medium hover:underline"
            >
              立即注册
            </a>
          </p>
        </div>
      </section>
    </main>
  );
}

/* ====================================================================== *
 * UnderlineInput —— spec §一 下划线输入框(label 在上)
 * ====================================================================== */

interface UnderlineInputProps {
  id: string;
  label: string;
  type: string;
  value: string;
  onChange: (v: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  autoComplete?: string;
  autoFocus?: boolean;
  error?: string | null;
  suffix?: React.ReactNode;
}

function UnderlineInput({
  id,
  label,
  type,
  value,
  onChange,
  onFocus,
  onBlur,
  autoComplete,
  autoFocus,
  error,
  suffix,
}: UnderlineInputProps) {
  const [focused, setFocused] = React.useState(false);
  const hasError = Boolean(error);
  return (
    <div>
      <label
        htmlFor={id}
        className="block text-xs font-medium text-ink-soft mb-2 tracking-wide"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => {
            setFocused(true);
            onFocus?.();
          }}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          aria-invalid={hasError || undefined}
          className={[
            "w-full h-10 bg-transparent text-base text-ink",
            "border-b transition-colors duration-200 ease-out-quart",
            "focus:outline-none placeholder:text-ink-mute",
            suffix ? "pr-10" : "",
            hasError ? "border-bad" : focused ? "border-ink" : "border-rule",
          ]
            .filter(Boolean)
            .join(" ")}
        />
        {suffix && (
          <div className="absolute right-0 top-1/2 -translate-y-1/2">{suffix}</div>
        )}
      </div>
      {error && (
        <p className="mt-1.5 text-xs text-bad font-medium" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/* ====================================================================== *
 * LoadingSplash —— 状态 0:全屏紫色 + 2 白点呼吸
 * ====================================================================== */

function LoadingSplash() {
  return (
    <main
      className="min-h-screen flex items-center justify-center"
      style={{ backgroundColor: "#7B5CF5" }}
      aria-label="加载中"
    >
      <div className="flex gap-4">
        <span className="w-3.5 h-3.5 rounded-full bg-white animate-[pulse_1.2s_ease-in-out_infinite]" />
        <span
          className="w-3.5 h-3.5 rounded-full bg-white animate-[pulse_1.2s_ease-in-out_infinite]"
          style={{ animationDelay: "0.4s" }}
        />
      </div>
    </main>
  );
}

/* ====================================================================== *
 * AnimatedCharacters —— 4 个角色 + 8 状态行为
 * ====================================================================== */

interface AnimChars {
  mouseX: number;
  mouseY: number;
  phase: Phase;
  focused: FocusField;
  showPassword: boolean;
}

function AnimatedCharacters({ mouseX, mouseY, phase, focused, showPassword }: AnimChars) {
  const purpleRef = React.useRef<HTMLDivElement>(null);
  const blackRef = React.useRef<HTMLDivElement>(null);
  const orangeRef = React.useRef<HTMLDivElement>(null);
  const yellowRef = React.useRef<HTMLDivElement>(null);

  function calc(ref: React.RefObject<HTMLElement>) {
    if (!ref.current) return { faceX: 0, faceY: 0 };
    const rect = ref.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 3;
    const dx = mouseX - cx;
    const dy = mouseY - cy;
    return {
      faceX: Math.max(-15, Math.min(15, dx / 20)),
      faceY: Math.max(-10, Math.min(10, dy / 30)),
    };
  }

  const purple = calc(purpleRef);
  const black = calc(blackRef);
  const yellow = calc(yellowRef);

  const isFocused = focused !== null; // 状态 3 / 4
  const focusY = focused === "password" ? 5 : 0; // 4 视线下移
  const isSubmitting = phase === "submitting";
  const isFailed = phase === "failed";
  const isSuccess = phase === "success";

  // spec §六 角色状态总表
  // 紫色 transform
  const purpleStyle: React.CSSProperties = (() => {
    if (isSuccess) return { transform: "translateY(-30px) scale(1.05)" };
    if (showPassword) return { transform: "skewX(20deg) translateX(-25px)" }; // 背身转向
    if (isFailed) return { transform: "translateY(15px) scale(0.95)" }; // 下沉
    if (isSubmitting) return { transform: "translateY(-5px) scale(1.01)" }; // 微紧张
    if (isFocused) return { transform: "skewX(-10deg) translateX(20px)" }; // 向右倾斜探头
    return {};
  })();

  // 黑色 transform
  const blackStyle: React.CSSProperties = (() => {
    if (isSuccess) return { transform: "translateY(-30px)" };
    if (showPassword) return { transform: "translateY(8px)" }; // 微低头(捂眼用 expression)
    if (isFailed) return { transform: "translateY(15px) skewX(-3deg)" }; // 低头
    if (isSubmitting) return { transform: "translateY(-3px)" };
    if (isFocused) return { transform: "skewX(-6deg) translate(15px, 5px)" }; // 弯腰前倾朝右
    return {};
  })();

  // 橙色:静止(spec §六 无变化)
  const orangeStyle: React.CSSProperties = isSuccess
    ? { transform: "translateY(-15px) scale(1.02)" }
    : {};

  // 黄色 transform
  const yellowStyle: React.CSSProperties = (() => {
    if (isSuccess) return { transform: "translateY(-30px)" };
    if (showPassword) return { transform: "translateY(5px)" };
    if (isFailed) return { transform: "translateY(8px)" };
    if (isSubmitting) return { transform: "translateY(-3px)" };
    if (isFocused) return { transform: "skewX(-8deg) translate(10px, 0)" }; // 朝右探头
    return {};
  })();

  // 入场动画(状态 1):4 角色从顶部依次掉落
  const introCls = phase === "intro" ? "animate-[drop_900ms_cubic-bezier(0.34,1.56,0.64,1)_both]" : "";
  const introDelays = { black: "0ms", purple: "100ms", yellow: "200ms", orange: "300ms" };

  // 眼睛 expression
  function eyeExpr(char: "purple" | "black" | "yellow"): EyeExpression {
    if (showPassword) return "closed"; // 状态 7:捂眼
    if (isFailed) return "sad"; // 状态 6:耷拉
    return "normal";
  }

  // 各角色 mouse-tracking 锚点(face)
  const purpleFace = { x: 45 + purple.faceX, y: 40 + purple.faceY + focusY };
  const blackFace = { x: 26 + black.faceX, y: 32 + black.faceY + focusY };
  const yellowFace = { x: 35 + yellow.faceX, y: 70 + yellow.faceY + focusY };

  const transitionAll = "all 700ms cubic-bezier(0.34, 1.56, 0.64, 1)";
  const transitionFailed = "all 600ms cubic-bezier(0.25, 1, 0.5, 1)";
  const trans = isFailed ? transitionFailed : transitionAll;

  return (
    <div className="relative" style={{ width: 520, height: 440 }}>
      {/* 紫色 ④ 矩形(最后,可倾斜) */}
      <div
        ref={purpleRef}
        className={`absolute ${introCls}`}
        style={{
          bottom: 0,
          left: 90,
          width: 180,
          height: 380,
          backgroundColor: "#7B5CF5",
          borderRadius: "12px 12px 0 0",
          zIndex: 1,
          transformOrigin: "bottom center",
          transition: trans,
          animationDelay: introDelays.purple,
          ...purpleStyle,
        }}
      >
        <div
          className="absolute flex"
          style={{
            gap: 32,
            left: purpleFace.x,
            top: purpleFace.y,
            transition: trans,
          }}
        >
          <Eye size={20} pupilSize={8} maxDistance={5} mouseX={mouseX} mouseY={mouseY} hasSocket expression={eyeExpr("purple")} />
          <Eye size={20} pupilSize={8} maxDistance={5} mouseX={mouseX} mouseY={mouseY} hasSocket expression={eyeExpr("purple")} />
        </div>
      </div>

      {/* 黑色 ③ 高瘦长方形 */}
      <div
        ref={blackRef}
        className={`absolute ${introCls}`}
        style={{
          bottom: 0,
          left: 250,
          width: 110,
          height: 320,
          backgroundColor: "#2D2D2D",
          borderRadius: "10px 10px 0 0",
          zIndex: 2,
          transformOrigin: "bottom center",
          transition: trans,
          animationDelay: introDelays.black,
          ...blackStyle,
        }}
      >
        <div
          className="absolute flex"
          style={{
            gap: 22,
            left: blackFace.x,
            top: blackFace.y,
            transition: trans,
          }}
        >
          <Eye size={16} pupilSize={6} maxDistance={4} mouseX={mouseX} mouseY={mouseY} hasSocket expression={eyeExpr("black")} />
          <Eye size={16} pupilSize={6} maxDistance={4} mouseX={mouseX} mouseY={mouseY} hasSocket expression={eyeExpr("black")} />
        </div>
      </div>

      {/* 黄色 ② 鸟形/水滴竖向 */}
      <div
        ref={yellowRef}
        className={`absolute ${introCls}`}
        style={{
          bottom: 0,
          left: 340,
          width: 130,
          height: 240,
          zIndex: 3,
          transformOrigin: "bottom center",
          transition: trans,
          animationDelay: introDelays.yellow,
          ...yellowStyle,
        }}
      >
        <YellowDropShape />
        {/* 眼睛(线条样式)— spec 黄色"线条眼睛" */}
        <div
          className="absolute flex"
          style={{
            gap: 18,
            left: yellowFace.x,
            top: yellowFace.y,
            transition: trans,
          }}
        >
          <YellowEye expression={eyeExpr("yellow")} mouseX={mouseX} mouseY={mouseY} />
          <YellowEye expression={eyeExpr("yellow")} mouseX={mouseX} mouseY={mouseY} />
        </div>
        {/* 嘴 */}
        <YellowMouth
          left={35 + yellow.faceX}
          top={120 + yellow.faceY + focusY}
          mood={isSuccess ? "open" : isFailed ? "sad" : "neutral"}
        />
      </div>

      {/* 橙色 ① 大半圆 — 最前最大,无表情(spec §二) */}
      <div
        ref={orangeRef}
        className={`absolute ${introCls}`}
        style={{
          bottom: 0,
          left: 0,
          width: 280,
          height: 220,
          backgroundColor: "#FF9B6B",
          borderRadius: "140px 140px 0 0",
          zIndex: 4,
          transformOrigin: "bottom center",
          transition: trans,
          animationDelay: introDelays.orange,
          ...orangeStyle,
        }}
      />

      {/* 入场动画 keyframes(行内 style 注入,免动 tailwind config) */}
      <style jsx>{`
        @keyframes drop {
          0% { transform: translateY(-600px); opacity: 0; }
          70% { transform: translateY(20px); opacity: 1; }
          100% { transform: translateY(0); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

/* ====================================================================== *
 * YellowDropShape —— 黄色"鸟形/水滴竖向"(SVG)
 * ====================================================================== */

function YellowDropShape() {
  return (
    <svg
      viewBox="0 0 130 240"
      style={{ width: "100%", height: "100%", display: "block" }}
      preserveAspectRatio="none"
    >
      {/* 水滴竖向:顶部窄圆 + 底部宽 */}
      <path
        d="M 65 0 C 95 40, 130 100, 130 180 C 130 215, 100 240, 65 240 C 30 240, 0 215, 0 180 C 0 100, 35 40, 65 0 Z"
        fill="#E8D754"
      />
    </svg>
  );
}

/* ====================================================================== *
 * Eye / YellowEye / YellowMouth(同 v4,加 sad expression)
 * ====================================================================== */

type EyeExpression = "normal" | "closed" | "sad";

interface EyeProps {
  size: number;
  pupilSize: number;
  maxDistance: number;
  mouseX: number;
  mouseY: number;
  hasSocket?: boolean;
  expression?: EyeExpression;
}

function Eye({ size, pupilSize, maxDistance, mouseX, mouseY, hasSocket, expression = "normal" }: EyeProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [pos, setPos] = React.useState({ x: 0, y: 0 });

  React.useLayoutEffect(() => {
    if (expression !== "normal") return;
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
  }, [mouseX, mouseY, maxDistance, expression]);

  if (expression !== "normal") {
    // closed:平直横线;sad:下弯弧线(耷拉)
    const lineEl =
      expression === "closed" ? (
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "20%",
            width: "60%",
            height: 2,
            backgroundColor: "#2D2D2D",
            borderRadius: 1,
            transform: "translateY(-50%)",
          }}
        />
      ) : (
        // sad:下弧 ⌒(180° 翻转的微笑 = 耷拉)
        <svg
          width={Math.max(10, size * 0.7)}
          height={Math.max(4, size * 0.35)}
          viewBox="0 0 14 6"
          style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)" }}
        >
          <path d="M 1 1 Q 7 6 13 1" stroke="#2D2D2D" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        </svg>
      );

    if (hasSocket) {
      return (
        <div
          ref={ref}
          style={{
            width: size,
            height: size,
            borderRadius: "50%",
            backgroundColor: "white",
            position: "relative",
          }}
        >
          {lineEl}
        </div>
      );
    }
    return (
      <div ref={ref} style={{ width: pupilSize, height: pupilSize, position: "relative" }}>
        {lineEl}
      </div>
    );
  }

  if (hasSocket) {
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

/** 黄色"线条眼睛"(spec §二)— 用细线 SVG */
function YellowEye({ expression, mouseX, mouseY }: { expression: EyeExpression; mouseX: number; mouseY: number }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [pos, setPos] = React.useState({ x: 0, y: 0 });

  React.useLayoutEffect(() => {
    if (expression !== "normal") return;
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = mouseX - cx;
    const dy = mouseY - cy;
    const dist = Math.min(Math.sqrt(dx * dx + dy * dy), 3);
    const angle = Math.atan2(dy, dx);
    setPos({
      x: dist === 0 ? 0 : Math.cos(angle) * dist,
      y: dist === 0 ? 0 : Math.sin(angle) * dist,
    });
  }, [mouseX, mouseY, expression]);

  if (expression === "closed") {
    return (
      <svg width="14" height="6" viewBox="0 0 14 6">
        <path d="M 1 3 L 13 3" stroke="#2D2D2D" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </svg>
    );
  }
  if (expression === "sad") {
    return (
      <svg width="14" height="6" viewBox="0 0 14 6">
        <path d="M 1 1 Q 7 6 13 1" stroke="#2D2D2D" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </svg>
    );
  }
  // normal:小黑点跟随鼠标
  return (
    <div
      ref={ref}
      style={{
        width: 8,
        height: 8,
        borderRadius: "50%",
        backgroundColor: "#2D2D2D",
        transform: `translate(${pos.x}px, ${pos.y}px)`,
        transition: "transform 200ms ease-out",
      }}
    />
  );
}

function YellowMouth({ left, top, mood }: { left: number; top: number; mood: "neutral" | "sad" | "open" }) {
  const paths = {
    neutral: "M 5 10 L 55 10",
    sad: "M 5 4 Q 30 22 55 4",
    open: "M 18 5 Q 30 22 42 5 Q 30 18 18 5 Z",
  };
  return (
    <div
      style={{
        position: "absolute",
        left,
        top,
        transition: "all 300ms cubic-bezier(0.4, 0, 0.2, 1)",
      }}
    >
      <svg width="60" height="22" viewBox="0 0 60 22">
        <path
          d={paths[mood]}
          stroke="#2D2D2D"
          strokeWidth="3"
          fill={mood === "open" ? "#2D2D2D" : "none"}
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

/* ---------------- Icons ---------------- */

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

/** 提交按钮内的箭头光标(spec §三 状态 5) */
function ArrowCursorIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
      <path d="M3 2 L 3 18 L 8 14 L 11 22 L 14 21 L 11 13 L 18 13 Z" />
    </svg>
  );
}
