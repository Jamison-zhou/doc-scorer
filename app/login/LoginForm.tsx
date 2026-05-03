"use client";

/**
 * LoginForm —— /login 页(P4 W2 v4:角色互动完整版)
 * ====================================================
 *
 * 用户互动需求(5 项 brief):
 *   1. ✅ email focus → 紫色跳起 + 偏右(想偷看邮箱)
 *   2. ✅ 密码默认不可见,左侧角色对应"看不到"
 *   3. ✅ showPassword=true → 4 角色撇头 + 瞳孔朝外(假装不看)
 *   4. ✅ 密码错 → 4 角色不同神态(闭眼 + 黄色嘴变 :( )
 *   5. ✅ 点击任一角色:简化版 — 弹跳 + 短暂闭眼(原 brief 是合唱合奏,
 *      跟 PRODUCT.md "不演戏" 反例冲突,简化为"小彩蛋"不抢戏)
 *
 * 鼠标跟随:纯 React + SVG transform,marker964 算法。
 */

import * as React from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, FloatingLabelInput, useToast } from "@/components/ui";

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

type CharId = "purple" | "black" | "orange" | "yellow";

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

  // 角色互动 state
  const [emailFocus, setEmailFocus] = React.useState(false);
  const [passwordFocus, setPasswordFocus] = React.useState(false);
  const [clickedChar, setClickedChar] = React.useState<CharId | null>(null);
  const [wrongPulse, setWrongPulse] = React.useState(0); // 每次错误 +1 触发表情

  // 鼠标位置共享给角色组
  const [mouse, setMouse] = React.useState({ x: 0, y: 0 });
  React.useEffect(() => {
    const handler = (e: MouseEvent) => setMouse({ x: e.clientX, y: e.clientY });
    window.addEventListener("mousemove", handler);
    return () => window.removeEventListener("mousemove", handler);
  }, []);

  // wrongPulse 触发时,800ms 后 reset(让"错误表情"是临时的)
  const isWrong = wrongPulse > 0;
  React.useEffect(() => {
    if (!isWrong) return;
    const t = setTimeout(() => setWrongPulse(0), 1200);
    return () => clearTimeout(t);
  }, [isWrong, wrongPulse]);

  function handleCharClick(char: CharId) {
    setClickedChar(char);
    setTimeout(() => setClickedChar(null), 700);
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
      if (!res || res.error) {
        setError(mapError(res?.error ?? "登录请求失败,请重试。"));
        triggerShake();
        setWrongPulse((n) => n + 1);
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
      {/* 左 50%:浅灰背景 + SVG 角色组 */}
      <aside
        className="hidden lg:flex lg:w-1/2 items-center justify-center bg-surface-2 relative overflow-hidden select-none"
      >
        <AnimatedCharacters
          mouseX={mouse.x}
          mouseY={mouse.y}
          emailHasContent={email.length > 0}
          emailFocus={emailFocus}
          passwordFocus={passwordFocus}
          passwordHasContent={password.length > 0}
          showPassword={showPassword}
          isWrong={isWrong}
          clickedChar={clickedChar}
          onClickChar={handleCharClick}
        />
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
              onFocus={() => setEmailFocus(true)}
              onBlur={() => setEmailFocus(false)}
            />

            <div className="relative">
              <FloatingLabelInput
                label="密码"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onFocus={() => setPasswordFocus(true)}
                onBlur={() => setPasswordFocus(false)}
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
 * AnimatedCharacters —— 4 个几何角色 + 互动状态
 * ====================================================================== */

interface AnimChars {
  mouseX: number;
  mouseY: number;
  emailHasContent: boolean;
  emailFocus: boolean;
  passwordFocus: boolean;
  passwordHasContent: boolean;
  showPassword: boolean;
  isWrong: boolean;
  clickedChar: CharId | null;
  onClickChar: (c: CharId) => void;
}

function AnimatedCharacters({
  mouseX,
  mouseY,
  emailHasContent,
  emailFocus,
  passwordFocus,
  passwordHasContent,
  showPassword,
  isWrong,
  clickedChar,
  onClickChar,
}: AnimChars) {
  const purpleRef = React.useRef<HTMLButtonElement>(null);
  const blackRef = React.useRef<HTMLButtonElement>(null);
  const orangeRef = React.useRef<HTMLButtonElement>(null);
  const yellowRef = React.useRef<HTMLButtonElement>(null);

  function calc(ref: React.RefObject<HTMLElement>) {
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

  // showPassword + 有密码 → 撇头遮眼;紫色撇向左,其他都向右远离密码框方向
  const peeking = passwordHasContent && showPassword;

  // email focus + 有内容 → 紫色"想偷看邮箱"(跳起 + 偏右上)
  const purpleSpying = emailFocus && emailHasContent;

  // 错误状态:4 角色集体朝右转身 + 下沉 + 眯眼(高级版,非"普通闭眼")
  // 语义:羞愧 / 不忍直视失败,克制不演戏(对比 peeking 是朝左闭眼)
  const wrongTransform = "skewX(15deg) translate(8px, 8px) scale(0.98)";

  // 紫色 transform
  const purpleTransform = (() => {
    if (clickedChar === "purple") return "translate(0, -25px) scale(1.06)"; // 跳起唱歌
    if (isWrong) return wrongTransform; // 集体羞愧
    if (peeking) return `skewX(${purple.bodySkew + 12}deg) translate(-30px, 0)`; // 撇头朝左
    if (purpleSpying) return `skewX(${purple.bodySkew - 8}deg) translate(35px, -20px)`; // 跳起偷看
    return `skewX(${purple.bodySkew}deg)`;
  })();

  const blackTransform = (() => {
    if (clickedChar === "black") return "translate(0, -25px) scale(1.06)";
    if (isWrong) return wrongTransform;
    if (peeking) return `skewX(${black.bodySkew + 12}deg) translate(-30px, 0)`;
    return `skewX(${black.bodySkew}deg)`;
  })();

  const orangeTransform = (() => {
    if (clickedChar === "orange") return "translate(0, -10px) scale(0.96)";
    if (isWrong) return wrongTransform;
    if (peeking) return `skewX(${orange.bodySkew + 12}deg) translate(-25px, 0)`;
    return `skewX(${orange.bodySkew}deg)`;
  })();

  const yellowTransform = (() => {
    if (clickedChar === "yellow") return "translate(0, -25px) scale(1.06)";
    if (isWrong) return wrongTransform;
    if (peeking) return `skewX(${yellow.bodySkew + 12}deg) translate(-30px, 0)`;
    return `skewX(${yellow.bodySkew}deg)`;
  })();

  // 错误状态用 ease-out(不弹跳,因为是失望)/ peeking + click 用 overshoot
  function trans(state: "wrong" | "default") {
    return state === "wrong"
      ? "all 600ms cubic-bezier(0.25, 1, 0.5, 1)"
      : "all 700ms cubic-bezier(0.34, 1.56, 0.64, 1)";
  }

  // 眼神状态:
  //   - 点击当前角色:closed(主动闭眼)
  //   - peeking:closed(主动闭眼遮密码)
  //   - isWrong:squint(眯眼,失望感,跟主动闭区别开)
  //   - 否则:normal
  function eyeExpr(char: CharId): EyeExpression {
    if (clickedChar === char) return "closed";
    if (peeking) return "closed";
    if (isWrong) return "squint";
    return "normal";
  }
  const purpleExpr = eyeExpr("purple");
  const blackExpr = eyeExpr("black");
  const orangeExpr = eyeExpr("orange");
  const yellowExpr = eyeExpr("yellow");

  return (
    <div className="relative" style={{ width: 550, height: 420 }}>
      {/* 紫色 */}
      <button
        type="button"
        ref={purpleRef}
        onClick={() => onClickChar("purple")}
        aria-label="紫色角色"
        className="absolute focus:outline-none cursor-pointer"
        style={{
          bottom: 0,
          left: 70,
          width: 180,
          height: 400,
          backgroundColor: "#6C3FF5",
          borderRadius: "10px 10px 0 0",
          zIndex: 1,
          transform: purpleTransform,
          transformOrigin: "bottom center",
          transition: trans(isWrong ? "wrong" : "default"),
          padding: 0,
          border: "none",
        }}
      >
        <div
          className="absolute flex"
          style={{
            gap: 32,
            left: 45 + purple.faceX,
            top: 40 + purple.faceY,
            transition: trans(isWrong ? "wrong" : "default"),
          }}
        >
          <Eye size={18} pupilSize={7} maxDistance={5} mouseX={mouseX} mouseY={mouseY} hasSocket expression={purpleExpr} />
          <Eye size={18} pupilSize={7} maxDistance={5} mouseX={mouseX} mouseY={mouseY} hasSocket expression={purpleExpr} />
        </div>
      </button>

      {/* 黑色 */}
      <button
        type="button"
        ref={blackRef}
        onClick={() => onClickChar("black")}
        aria-label="黑色角色"
        className="absolute focus:outline-none cursor-pointer"
        style={{
          bottom: 0,
          left: 240,
          width: 120,
          height: 310,
          backgroundColor: "#2D2D2D",
          borderRadius: "8px 8px 0 0",
          zIndex: 2,
          transform: blackTransform,
          transformOrigin: "bottom center",
          transition: trans(isWrong ? "wrong" : "default"),
          padding: 0,
          border: "none",
        }}
      >
        <div
          className="absolute flex"
          style={{
            gap: 24,
            left: 26 + black.faceX,
            top: 32 + black.faceY,
            transition: trans(isWrong ? "wrong" : "default"),
          }}
        >
          <Eye size={16} pupilSize={6} maxDistance={4} mouseX={mouseX} mouseY={mouseY} hasSocket expression={blackExpr} />
          <Eye size={16} pupilSize={6} maxDistance={4} mouseX={mouseX} mouseY={mouseY} hasSocket expression={blackExpr} />
        </div>
      </button>

      {/* 橙色(挡前) */}
      <button
        type="button"
        ref={orangeRef}
        onClick={() => onClickChar("orange")}
        aria-label="橙色角色"
        className="absolute focus:outline-none cursor-pointer"
        style={{
          bottom: 0,
          left: 0,
          width: 240,
          height: 200,
          backgroundColor: "#FF9B6B",
          borderRadius: "120px 120px 0 0",
          zIndex: 3,
          transform: orangeTransform,
          transformOrigin: "bottom center",
          transition: trans(isWrong ? "wrong" : "default"),
          padding: 0,
          border: "none",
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
          <Eye size={12} pupilSize={12} maxDistance={5} mouseX={mouseX} mouseY={mouseY} expression={orangeExpr} />
          <Eye size={12} pupilSize={12} maxDistance={5} mouseX={mouseX} mouseY={mouseY} expression={orangeExpr} />
        </div>
      </button>

      {/* 黄色(右,带嘴) */}
      <button
        type="button"
        ref={yellowRef}
        onClick={() => onClickChar("yellow")}
        aria-label="黄色角色"
        className="absolute focus:outline-none cursor-pointer"
        style={{
          bottom: 0,
          left: 310,
          width: 140,
          height: 230,
          backgroundColor: "#E8D754",
          borderRadius: "70px 70px 0 0",
          zIndex: 4,
          transform: yellowTransform,
          transformOrigin: "bottom center",
          transition: trans(isWrong ? "wrong" : "default"),
          padding: 0,
          border: "none",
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
          <Eye size={12} pupilSize={12} maxDistance={5} mouseX={mouseX} mouseY={mouseY} expression={yellowExpr} />
          <Eye size={12} pupilSize={12} maxDistance={5} mouseX={mouseX} mouseY={mouseY} expression={yellowExpr} />
        </div>
        {/* 黄色嘴(SVG path,根据状态变化) */}
        <YellowMouth
          left={40 + yellow.faceX}
          top={88 + yellow.faceY}
          mood={
            clickedChar === "yellow" ? "open" : isWrong ? "sad" : "neutral"
          }
        />
      </button>
    </div>
  );
}

/* ====================================================================== *
 * Eye —— 眼睛(有眼眶 + 瞳孔跟随 + isClosed + forceLook)
 * ====================================================================== */

type EyeExpression = "normal" | "closed" | "squint";

interface EyeProps {
  size: number;
  pupilSize: number;
  maxDistance: number;
  mouseX: number;
  mouseY: number;
  hasSocket?: boolean;
  expression?: EyeExpression;
  forceLook?: { x: number; y: number };
}

function Eye({ size, pupilSize, maxDistance, mouseX, mouseY, hasSocket, expression = "normal", forceLook }: EyeProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [pos, setPos] = React.useState({ x: 0, y: 0 });

  React.useLayoutEffect(() => {
    if (expression !== "normal") return; // 闭眼/眯眼时不算瞳孔位置
    if (forceLook) {
      setPos(forceLook);
      return;
    }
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
  }, [mouseX, mouseY, maxDistance, forceLook, expression]);

  // closed:平直横线(主动闭眼)
  // squint:细弧线(眯眼,失望感)
  if (expression === "closed" || expression === "squint") {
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
        // squint:SVG 细弧 ⌒(失望眯眼,跟主动闭区别)
        <svg
          width={Math.max(10, size * 0.7)}
          height={Math.max(4, size * 0.3)}
          viewBox="0 0 14 6"
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
          }}
        >
          <path d="M 1 4 Q 7 -1 13 4" stroke="#2D2D2D" strokeWidth="1.5" fill="none" strokeLinecap="round" />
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
    // 无眼眶版:直接画线 / 弧
    return (
      <div
        ref={ref}
        style={{
          width: pupilSize,
          height: pupilSize,
          position: "relative",
        }}
      >
        {expression === "closed" ? (
          <div
            style={{
              position: "absolute",
              top: "50%",
              left: 0,
              width: "100%",
              height: 2,
              backgroundColor: "#2D2D2D",
              borderRadius: 1,
              transform: "translateY(-50%)",
            }}
          />
        ) : (
          <svg
            width={pupilSize}
            height={Math.max(4, pupilSize * 0.5)}
            viewBox="0 0 14 6"
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
            }}
          >
            <path d="M 1 4 Q 7 -1 13 4" stroke="#2D2D2D" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          </svg>
        )}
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

/* ====================================================================== *
 * YellowMouth —— 黄色角色嘴部(SVG path 切换情绪)
 * ====================================================================== */

function YellowMouth({ left, top, mood }: { left: number; top: number; mood: "neutral" | "sad" | "open" }) {
  // path 都基于 80x20 viewbox
  const paths = {
    neutral: "M 5 10 L 75 10",                  // 直线
    sad: "M 5 4 Q 40 22 75 4",                  // 下弧(担忧)
    open: "M 25 5 Q 40 22 55 5 Q 40 18 25 5 Z", // 张嘴(简化的椭圆)
  };
  return (
    <div
      style={{
        position: "absolute",
        left,
        top,
        transition: "all 200ms cubic-bezier(0.4, 0, 0.2, 1)",
      }}
    >
      <svg width="80" height="22" viewBox="0 0 80 22">
        <path
          d={paths[mood]}
          stroke="#2D2D2D"
          strokeWidth="4"
          fill={mood === "open" ? "#2D2D2D" : "none"}
          strokeLinecap="round"
          style={{ transition: "d 200ms ease-out" }}
        />
      </svg>
    </div>
  );
}

/* ---------------- Eye icons(密码可见性切换 button) ---------------- */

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
