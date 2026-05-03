"use client";

/**
 * Mascot —— /register 单角色装饰 (P4 W2 Wave 3)
 * ==================================================
 *
 * 灵感
 * ----
 * nortjobs.com/zh-CN/cadastro/candidato 的 mascot 状态机分析(.scratch/mascot_full_flow):
 *   - 12 个驱动 SVG 元素:2 眼皮(translateY) / 2 瞳孔(translate) / 4 高光(rotate)
 *     / 2 手(覆盖眼睛) / 1 嘴(3 态 path morphing)
 *   - 9 状态:idle / sleepy / typing / password-cover / surprised-O / submitting /
 *            success / error / click-squish
 *
 * 本实现偏离
 * ----------
 * - 配色 monochrome:nortjobs 的钴蓝 → 我们 ink 黑(oklch 0.20)+ accent 橙
 *   (oklch 0.50 0.16 45)做眼里高光;延续 W1 design token,与 doc-scorer
 *   "Swiss minimal" 调性一致。
 * - 形状:维持 nortjobs 半圆顶 dome,头露出底部,腰以下被裁掉(底部半坐式)。
 * - 9 状态机由 props 驱动(isTyping / showPassword / passwordLength / mode),
 *   layout 通过 AuthShellContext 把表单的输入态推过来。
 *
 * 状态 → 视觉映射(对照 .scratch/mascot_full_flow/flow_report.json)
 * ---------------------------------------------------------------
 * | mode + flags                          | bodyY | 眼皮Y | 嘴形    | 备注          |
 * | submitting                            | -8    | 0     | smile   | 向上 bounce   |
 * | success                               | -12   | +28   | bigSmile| 闭眼欢喜      |
 * | error                                 | +6    | +6    | sad     | 低头沮丧      |
 * | showPassword==false && password>0     | 0     | 0     | flat    | 手覆盖眼      |
 * | showPassword==true  && password>0     | -4    | 0     | oh      | "O" 惊讶      |
 * | isTyping                              | -4    | -8    | smile   | 瞪大笑        |
 * | idle (default)                        | 0     | 0     | smile   | 普通微笑      |
 * | mouse 静止 > 4s                       | 0     | +24   | flat    | 半眯眼        |
 *
 * 互动:点击 mascot → squish 0.95 + Y+8 → spring back 380ms。
 */

import * as React from "react";
import type { AuthShellMode } from "@/app/(auth)/AuthShellContext";

/* =============================================================== *
 * Props
 * =============================================================== */

export interface MascotProps {
  isTyping?: boolean;
  showPassword?: boolean;
  passwordLength?: number;
  mode?: AuthShellMode;
}

/* =============================================================== *
 * 状态推导(把 props 折成视觉变量)
 * =============================================================== */

interface VisualState {
  bodyY: number;        // 整个 svg 平移
  bodyScale: number;    // 点击时压扁
  eyelidY: number;      // 眼皮下沉(正数=闭眼,负数=瞪大)
  pupilForceX: number | null; // 强制看左/右(覆盖鼠标跟踪),null=跟鼠标
  pupilForceY: number | null;
  mouth: "smile" | "flat" | "oh" | "bigSmile" | "sad";
  handsCover: boolean;  // 手抬起遮眼(密码隐藏 + 有内容)
  highlightAccent: boolean; // 眼里小橙点(focus / typing 时点亮)
}

function deriveVisual(props: MascotProps, sleepy: boolean, clicked: boolean): VisualState {
  const { isTyping, showPassword, passwordLength = 0, mode = "idle" } = props;
  const hasPassword = passwordLength > 0;

  // 提交中
  if (mode === "submitting") {
    return {
      bodyY: -8,
      bodyScale: 1,
      eyelidY: 0,
      pupilForceX: null,
      pupilForceY: -3,
      mouth: "smile",
      handsCover: false,
      highlightAccent: true,
    };
  }
  // 成功(login/register 成功后短暂)
  if (mode === "success") {
    return {
      bodyY: -12,
      bodyScale: 1,
      eyelidY: 28,           // 闭眼欢喜
      pupilForceX: 0,
      pupilForceY: 0,
      mouth: "bigSmile",
      handsCover: false,
      highlightAccent: true,
    };
  }
  // 错误(banner 出现 / 字段红)
  if (mode === "error") {
    return {
      bodyY: clicked ? 14 : 6,
      bodyScale: clicked ? 0.96 : 1,
      eyelidY: 6,            // 半垂眼皮
      pupilForceX: 0,
      pupilForceY: 4,        // 低头看下
      mouth: "sad",
      handsCover: false,
      highlightAccent: false,
    };
  }
  // 密码隐藏 + 有内容 → 手覆盖眼
  if (hasPassword && !showPassword) {
    return {
      bodyY: clicked ? 8 : 0,
      bodyScale: clicked ? 0.95 : 1,
      eyelidY: 0,
      pupilForceX: 0,
      pupilForceY: 0,
      mouth: "flat",
      handsCover: true,
      highlightAccent: false,
    };
  }
  // 密码可见 + 有内容 → "O" 惊喜
  if (hasPassword && showPassword) {
    return {
      bodyY: clicked ? 4 : -4,
      bodyScale: clicked ? 0.95 : 1,
      eyelidY: -4,           // 略瞪
      pupilForceX: 0,
      pupilForceY: -2,
      mouth: "oh",
      handsCover: false,
      highlightAccent: true,
    };
  }
  // 输入中(focus 在某 input 上)
  if (isTyping) {
    return {
      bodyY: clicked ? 4 : -4,
      bodyScale: clicked ? 0.95 : 1,
      eyelidY: -8,           // 瞪大
      pupilForceX: null,
      pupilForceY: null,
      mouth: "smile",
      handsCover: false,
      highlightAccent: true,
    };
  }
  // 鼠标静止 > 4s → 半眯眼
  if (sleepy) {
    return {
      bodyY: 0,
      bodyScale: 1,
      eyelidY: 24,
      pupilForceX: 0,
      pupilForceY: 0,
      mouth: "flat",
      handsCover: false,
      highlightAccent: false,
    };
  }
  // 默认 idle
  return {
    bodyY: clicked ? 8 : 0,
    bodyScale: clicked ? 0.95 : 1,
    eyelidY: 0,
    pupilForceX: null,
    pupilForceY: null,
    mouth: "smile",
    handsCover: false,
    highlightAccent: false,
  };
}

/* =============================================================== *
 * Mouth path 库(对应 nortjobs 27/53/57 + 自定义 sad)
 * 视图坐标:嘴中心 (200, 220)。SVG path 用 viewBox 200x300。
 * =============================================================== */

const MOUTHS: Record<VisualState["mouth"], string> = {
  // 平嘴(短横线)
  flat: "M 175 220 L 225 220",
  // 普通微笑(浅 U)
  smile: "M 172 215 Q 200 234 228 215",
  // 大笑(深 U + 略宽)
  bigSmile: "M 165 210 Q 200 248 235 210",
  // "O" 惊讶(椭圆 path,close)
  oh: "M 195 215 a 5 6 0 1 0 10 0 a 5 6 0 1 0 -10 0 Z",
  // 沮丧(倒 U)
  sad: "M 175 226 Q 200 210 225 226",
};

/* =============================================================== *
 * Mascot 主组件
 * =============================================================== */

export default function Mascot(props: MascotProps) {
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const [mouseX, setMouseX] = React.useState(0);
  const [mouseY, setMouseY] = React.useState(0);
  const [sleepy, setSleepy] = React.useState(false);
  const [clicked, setClicked] = React.useState(false);
  const [blink, setBlink] = React.useState(false);

  // 鼠标 + sleepy 计时
  React.useEffect(() => {
    let sleepTimer: ReturnType<typeof setTimeout>;
    const armSleepTimer = () => {
      clearTimeout(sleepTimer);
      setSleepy(false);
      sleepTimer = setTimeout(() => setSleepy(true), 4000);
    };
    const handler = (e: MouseEvent) => {
      setMouseX(e.clientX);
      setMouseY(e.clientY);
      armSleepTimer();
    };
    window.addEventListener("mousemove", handler);
    armSleepTimer();
    return () => {
      window.removeEventListener("mousemove", handler);
      clearTimeout(sleepTimer);
    };
  }, []);

  // 随机眨眼(每 3-7s 一次,持续 140ms)
  React.useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timeoutId = setTimeout(
        () => {
          setBlink(true);
          setTimeout(() => {
            setBlink(false);
            schedule();
          }, 140);
        },
        Math.random() * 4000 + 3000,
      );
    };
    schedule();
    return () => clearTimeout(timeoutId);
  }, []);

  const visual = deriveVisual(props, sleepy, clicked);

  // 瞳孔位置:跟鼠标 atan2,但优先 forceX/Y
  const pupil = React.useMemo(() => {
    if (visual.pupilForceX !== null && visual.pupilForceY !== null) {
      return { x: visual.pupilForceX, y: visual.pupilForceY };
    }
    if (!wrapRef.current) return { x: 0, y: 0 };
    const rect = wrapRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2 - 30; // 头偏上一点
    const dx = mouseX - cx;
    const dy = mouseY - cy;
    const dist = Math.min(Math.sqrt(dx * dx + dy * dy), 6);
    const angle = Math.atan2(dy, dx);
    return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist };
  }, [visual.pupilForceX, visual.pupilForceY, mouseX, mouseY]);

  // 点击 → squish 380ms
  const handleClick = () => {
    setClicked(true);
    setTimeout(() => setClicked(false), 380);
  };

  // 实际眼皮 Y(叠加随机眨眼)
  const eyelidY = blink ? 28 : visual.eyelidY;

  return (
    <div
      ref={wrapRef}
      onClick={handleClick}
      className="relative cursor-pointer select-none"
      style={{
        width: 400,
        height: 400,
        transform: `translateY(${visual.bodyY}px) scale(${visual.bodyScale})`,
        transformOrigin: "bottom center",
        transition: "transform 380ms cubic-bezier(0.34, 1.56, 0.64, 1)", // overshoot for spring
      }}
      role="img"
      aria-label="doc-scorer 吉祥物"
    >
      <svg
        viewBox="0 0 400 400"
        width="400"
        height="400"
        className="overflow-visible"
      >
        {/* === 身体(半圆顶 dome,从底部 400 升到 顶 80,圆顶半径 ~160) === */}
        <path
          d="M 80 400 L 80 200 Q 80 60 200 60 Q 320 60 320 200 L 320 400 Z"
          fill="oklch(0.20 0.012 60)"
        />

        {/* === 身体腮红(微妙的橙色 highlight,monochrome 中的一抹温度) === */}
        {visual.highlightAccent && (
          <>
            <ellipse
              cx="125"
              cy="250"
              rx="22"
              ry="14"
              fill="oklch(0.50 0.16 45)"
              opacity="0.18"
            />
            <ellipse
              cx="275"
              cy="250"
              rx="22"
              ry="14"
              fill="oklch(0.50 0.16 45)"
              opacity="0.18"
            />
          </>
        )}

        {/* === 眼白 === */}
        <ellipse cx="155" cy="180" rx="32" ry="36" fill="oklch(0.985 0.003 60)" />
        <ellipse cx="245" cy="180" rx="32" ry="36" fill="oklch(0.985 0.003 60)" />

        {/* === 瞳孔(跟鼠标) === */}
        <circle
          cx={155 + pupil.x}
          cy={180 + pupil.y}
          r="13"
          fill="oklch(0.20 0.012 60)"
          style={{ transition: "cx 120ms ease-out, cy 120ms ease-out" }}
        />
        <circle
          cx={245 + pupil.x}
          cy={180 + pupil.y}
          r="13"
          fill="oklch(0.20 0.012 60)"
          style={{ transition: "cx 120ms ease-out, cy 120ms ease-out" }}
        />

        {/* === 眼里高光(focus / typing 点亮 accent;否则白色) === */}
        <circle
          cx={150 + pupil.x * 0.6}
          cy={174 + pupil.y * 0.6}
          r="4"
          fill={visual.highlightAccent ? "oklch(0.70 0.18 45)" : "oklch(0.985 0.003 60)"}
          style={{ transition: "cx 120ms ease-out, cy 120ms ease-out, fill 200ms ease-out" }}
        />
        <circle
          cx={240 + pupil.x * 0.6}
          cy={174 + pupil.y * 0.6}
          r="4"
          fill={visual.highlightAccent ? "oklch(0.70 0.18 45)" : "oklch(0.985 0.003 60)"}
          style={{ transition: "cx 120ms ease-out, cy 120ms ease-out, fill 200ms ease-out" }}
        />

        {/* === 眼皮(从顶部往下覆盖,clipPath 限制在眼白椭圆内) === */}
        <defs>
          <clipPath id="leftEyeClip">
            <ellipse cx="155" cy="180" rx="32" ry="36" />
          </clipPath>
          <clipPath id="rightEyeClip">
            <ellipse cx="245" cy="180" rx="32" ry="36" />
          </clipPath>
        </defs>
        <g clipPath="url(#leftEyeClip)">
          <rect
            x="120"
            y="120"
            width="70"
            height="40"
            fill="oklch(0.20 0.012 60)"
            style={{
              transform: `translateY(${eyelidY}px)`,
              transition: "transform 240ms cubic-bezier(0.25, 1, 0.5, 1)",
            }}
          />
        </g>
        <g clipPath="url(#rightEyeClip)">
          <rect
            x="210"
            y="120"
            width="70"
            height="40"
            fill="oklch(0.20 0.012 60)"
            style={{
              transform: `translateY(${eyelidY}px)`,
              transition: "transform 240ms cubic-bezier(0.25, 1, 0.5, 1)",
            }}
          />
        </g>

        {/* === 手(覆盖眼睛,密码模式下抬起) === */}
        {/* 默认在身体下方 (Y=320),覆盖眼时抬到 (Y=170) */}
        <g
          style={{
            transform: `translateY(${visual.handsCover ? 0 : 150}px)`,
            transition: "transform 380ms cubic-bezier(0.25, 1, 0.5, 1)",
            opacity: visual.handsCover ? 1 : 0,
          }}
        >
          <ellipse cx="155" cy="180" rx="36" ry="32" fill="oklch(0.20 0.012 60)" />
          <ellipse cx="245" cy="180" rx="36" ry="32" fill="oklch(0.20 0.012 60)" />
          {/* 指缝高光(让手不只是黑块) */}
          <ellipse
            cx="155"
            cy="180"
            rx="28"
            ry="2"
            fill="oklch(0.42 0.010 60)"
            opacity="0.6"
          />
          <ellipse
            cx="245"
            cy="180"
            rx="28"
            ry="2"
            fill="oklch(0.42 0.010 60)"
            opacity="0.6"
          />
        </g>

        {/* === 嘴(SVG path morphing,带 d 过渡 — Smil 不可靠,这里用 React state + ease) === */}
        <MouthPath shape={visual.mouth} accent={visual.highlightAccent} />
      </svg>
    </div>
  );
}

/* =============================================================== *
 * MouthPath —— path d morphing(d 不能 transition,用 key 触发 re-mount + fade)
 * =============================================================== */

function MouthPath({
  shape,
  accent,
}: {
  shape: VisualState["mouth"];
  accent: boolean;
}) {
  const stroke = accent ? "oklch(0.70 0.18 45)" : "oklch(0.985 0.003 60)";
  return (
    <path
      key={shape}
      d={MOUTHS[shape]}
      stroke={stroke}
      strokeWidth="5"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill={shape === "oh" ? stroke : "none"}
      style={{
        animation: "mascotMouthIn 220ms cubic-bezier(0.25, 1, 0.5, 1) both",
      }}
    />
  );
}

// 嘴形切换动画(SMIL 兼容性差,用 CSS 关键帧 + key 重建)
if (typeof document !== "undefined") {
  const id = "mascot-mouth-keyframes";
  if (!document.getElementById(id)) {
    const style = document.createElement("style");
    style.id = id;
    style.textContent = `
      @keyframes mascotMouthIn {
        0% { opacity: 0; transform: translateY(2px) scaleY(0.7); }
        100% { opacity: 1; transform: translateY(0) scaleY(1); }
      }
    `;
    document.head.appendChild(style);
  }
}
