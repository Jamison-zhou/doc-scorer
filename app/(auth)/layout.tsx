"use client";

/**
 * (auth) 路由共享 layout —— 浮起卡片双栏(P4 W2 Wave 5 重写)
 * ============================================================================
 *
 * 二层结构(贴合 nortjobs 视觉,但配色按本项目 PRODUCT.md 调性):
 *
 *   ┌─────────────────────────────────────────────────────┐ 外层
 *   │   surface 底色 + 极轻纸纹(reduced-motion 友好)     │
 *   │                                                     │
 *   │   ┌───────────────────────────────────────────┐ 内层
 *   │   │   max-w-[1100px] 卡片                     │
 *   │   │   bg-surface · rounded-2xl                │
 *   │   │   border-rule + tiny shadow               │
 *   │   │                                           │
 *   │   │   ┌─────────────┬─────────────┐          │
 *   │   │   │  表单 50%   │  装饰 50%   │  (login: 装饰在左)
 *   │   │   │             │             │          │
 *   │   │   └─────────────┴─────────────┘          │
 *   │   └───────────────────────────────────────────┘
 *   └─────────────────────────────────────────────────────┘
 *
 * 设计取舍
 * --------
 * - **不再做 left% 滑动切换**:卡片化后滑动观感别扭。改为 key={pathname}
 *   触发 fadeIn 重放,login/register 间切换是淡入,不是滑动。
 * - **装饰区配色按项目 token**:不用 nortjobs 的 #faf9f6(偏编辑刊纸面),
 *   改用 surface-2(略深一档的中性灰),保持工程师工具调性。
 * - **不再做大字号 hero**:PRODUCT.md 明确"不演戏,该多大就多大"。
 *   register 装饰区改用低调的功能性文案,不是营销标语。
 *
 * AuthShell context 仍保留:DocCritique 装饰角色按 typing/showPassword/mode
 * 切微小状态(如批改气泡显隐)。
 */

import * as React from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { AuthShellProvider, useAuthShell } from "./AuthShellContext";
import AnimatedCharacters from "@/components/business/AnimatedCharacters";
import DocCritique from "@/components/business/DocCritique";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthShellProvider>
      <AuthShellInner>{children}</AuthShellInner>
    </AuthShellProvider>
  );
}

function AuthShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const isRegister = pathname.startsWith("/register");
  // login(默认):装饰区在左 / register:装饰区在右
  const decorRight = isRegister;

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center p-0 lg:p-8 relative"
      style={{
        backgroundColor: "oklch(0.93 0.006 60)",
      }}
    >
      {/* 外层极轻网格(更明显的"页面背景"层次,与卡片白底对比) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage:
            "linear-gradient(oklch(0.20 0.012 60 / 0.03) 1px, transparent 1px), linear-gradient(90deg, oklch(0.20 0.012 60 / 0.03) 1px, transparent 1px)",
          backgroundSize: "32px 32px",
        }}
      />

      {/* === 内层卡片 === */}
      <div
        className="
          relative w-full max-w-[1100px] min-h-screen lg:min-h-[640px]
          bg-surface lg:rounded-2xl
          flex flex-col lg:flex-row overflow-hidden
          lg:border lg:border-rule
        "
        style={{
          boxShadow:
            "0 1px 0 oklch(0.88 0.005 60), 0 24px 48px -20px oklch(0.20 0.012 60 / 0.18), 0 8px 16px -8px oklch(0.20 0.012 60 / 0.08)",
        }}
      >
        {/* 表单列(register/reset: 左 / login: 右) */}
        <div
          className={`
            w-full lg:w-1/2 flex flex-col items-center justify-center
            px-5 py-8 lg:p-12
            ${decorRight ? "order-1" : "order-1 lg:order-2"}
          `}
        >
          <div
            key={`form-${pathname}`}
            className="w-full flex justify-center"
            style={{ animation: "authPaneFadeIn 360ms cubic-bezier(0.25, 1, 0.5, 1) both" }}
          >
            {children}
          </div>
        </div>

        {/* 装饰列(register/reset: 右 / login: 左) */}
        <div
          className={`
            hidden lg:flex w-1/2 relative overflow-hidden
            ${decorRight ? "order-2" : "order-2 lg:order-1"}
          `}
          style={{
            backgroundColor: "oklch(0.97 0.004 60)",
            borderLeft: decorRight ? "1px solid oklch(0.90 0.005 60)" : "none",
            borderRight: !decorRight ? "1px solid oklch(0.90 0.005 60)" : "none",
          }}
        >
          {/* 极轻纸纹(细灰点阵,opacity 极低) */}
          <div
            className="absolute inset-0 pointer-events-none"
            aria-hidden="true"
            style={{
              backgroundImage:
                "radial-gradient(circle at 1px 1px, oklch(0.20 0.012 60 / 0.05) 1px, transparent 0)",
              backgroundSize: "20px 20px",
            }}
          />

          <DecorativePane isRegister={isRegister} />
        </div>
      </div>

      <style jsx>{`
        @keyframes authPaneFadeIn {
          0% {
            opacity: 0;
            transform: translateY(6px);
          }
          100% {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  );
}

/**
 * 装饰区:
 * - 顶部 wordmark + 一行小字定位说明(替代 hero)
 * - 中部:register=DocCritique / login=4 角色
 * - 底部占位
 */
function DecorativePane({
  isRegister,
}: {
  isRegister: boolean;
}) {
  const shell = useAuthShell();

  return (
    <div className="relative z-10 w-full h-full flex flex-col justify-between p-10 lg:p-12">
      {/* 顶部 */}
      <div className="flex flex-col gap-2">
        <Link
          href="/"
          className="font-display text-base font-semibold tracking-tight text-ink select-none hover:opacity-80 transition-opacity duration-150 ease-out self-start"
        >
          doc-scorer
        </Link>
        <p className="text-xs text-ink-mute tracking-wide uppercase">
          sales engineering · doc review
        </p>
      </div>

      {/* 中部 */}
      <div
        key={isRegister ? "doccritique" : "fourchars"}
        className="flex items-center justify-center"
        style={{
          animation: "authDecorFadeIn 420ms cubic-bezier(0.25, 1, 0.5, 1) both",
        }}
      >
        {isRegister ? (
          <DocCritique
            isTyping={shell.isTyping}
            showPassword={shell.showPassword}
            passwordLength={shell.passwordLength}
            mode={shell.mode}
          />
        ) : (
          <AnimatedCharacters
            isTyping={shell.isTyping}
            showPassword={shell.showPassword}
            passwordLength={shell.passwordLength}
          />
        )}
      </div>

      {/* 底部占位(保持 justify-between 三段布局) */}
      <div aria-hidden="true" />

      <style jsx>{`
        @keyframes authDecorFadeIn {
          0% {
            opacity: 0;
            transform: translateY(8px);
          }
          100% {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  );
}
