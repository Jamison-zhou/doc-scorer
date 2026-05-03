"use client";

/**
 * AnimatedCharacters —— 4 角色登录/注册页装饰(P4 W2 v6 / W2 register)
 * ====================================================================
 * 1:1 复刻 careercompass(arsh342/careercompass)登录页的 4 角色互动动画。
 *
 * 抽出原因
 * --------
 * P4 W2 第二波要做 /register,沿用相同的左侧装饰区(双栏布局,左角色右表单)。
 * 把原本写在 app/login/LoginForm.tsx 内的 ~400 行 Pupil/EyeBall/AnimatedCharacters
 * 抽到这里,login + register 两端 import,避免复制粘贴 ~400 行。
 *
 * 公开 API 仅 default export `AnimatedCharacters`,Pupil/EyeBall 是内部细节。
 * Props 与原版完全一致 —— isTyping / showPassword / passwordLength。
 *
 * 状态机
 * ------
 *   - isPurpleBlinking / isBlackBlinking —— 每 3-7s 随机眨眼 150ms
 *   - isLookingAtEachOther                —— isTyping 时 800ms 紫黑互望
 *   - isPurplePeeking                     —— showPassword + 有密码时,2-5s 间隔偷看 800ms
 *   - 紫色身高:isTyping || isHidingPassword 时 440px,否则 400px
 *   - 黑色 isLookingAtEachOther 时 skewX ×1.5 + 10 + translateX 20
 *   - showPassword + 有密码:紫色背身 / 紫黑闭眼朝外 / 橙黄看左 / 黄嘴位置变
 */

import * as React from "react";

/* ====================================================================== *
 * Pupil —— 纯瞳孔(无眼眶,跟随鼠标)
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
 * EyeBall —— 眼眶 + 瞳孔 + blink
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
 * AnimatedCharacters —— 公共默认导出
 * ====================================================================== */

export interface AnimatedCharactersProps {
  isTyping?: boolean;
  showPassword?: boolean;
  passwordLength?: number;
}

export default function AnimatedCharacters({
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
