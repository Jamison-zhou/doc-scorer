"use client";

/**
 * (auth) 路由共享 layout —— Atelier 玻璃壳双栏
 * ============================================================================
 *
 * Atelier 改版:
 *   - 大圆角玻璃壳 (28px radius, backdrop blur, 1px 内描边白)
 *   - 装饰区: 暖光晕 radial-gradient + Fraunces wordmark + 衬线斜体引语
 *   - 表单区: 半透明白 background
 *   - mascot 组件 (AnimatedCharacters / DocCritique) 完全不动
 *
 * login:  装饰区在左, 表单区在右
 * register: 装饰区在右, 表单区在左
 */

import * as React from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { AuthShellProvider, useAuthShell } from "./AuthShellContext";
import AnimatedCharacters from "@/components/business/AnimatedCharacters";
import DocCritique from "@/components/business/DocCritique";
import { Sprig } from "@/components/ui/Sprig";
import { AnimatedSparkle } from "@/components/ui/AnimatedSparkle";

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
      className="min-h-screen w-full flex items-center justify-center p-0 lg:p-4 relative"
      style={{
        background:
          "radial-gradient(900px 500px at 12% -10%, oklch(0.96 0.06 60 / 0.42), transparent 60%), radial-gradient(700px 500px at 88% 110%, oklch(0.94 0.05 280 / 0.32), transparent 60%), oklch(0.975 0.012 75)",
      }}
    >
      {/* 极细点阵底纹 */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: "radial-gradient(oklch(0.30 0.04 280 / 0.022) 1px, transparent 1px)",
          backgroundSize: "4px 4px",
        }}
      />

      {/* === 大圆角玻璃壳 === */}
      <div
        className={`relative w-full max-w-[1080px] min-h-screen lg:min-h-0 flex flex-col lg:flex-row overflow-hidden auth-glass-shell`}
        style={{
          background: "oklch(1 0 0 / 0.7)",
          WebkitBackdropFilter: "blur(14px)",
          backdropFilter: "blur(14px)",
          border: "1px solid oklch(1 0 0 / 0.7)",
          borderRadius: "0",
          boxShadow:
            "0 1px 0 oklch(1 0 0 / 0.85) inset, 0 18px 48px oklch(0.20 0.04 280 / 0.06), 0 48px 100px oklch(0.20 0.04 280 / 0.04)",
        }}
      >
        {/* 表单列 */}
        <div
          className={`w-full lg:w-1/2 flex flex-col items-center justify-center ${decorRight ? "order-1 lg:order-1" : "order-1 lg:order-2"}`}
          style={{ padding: "32px 48px", background: "oklch(1 0 0 / 0.55)" }}
        >
          <div
            key={`form-${pathname}`}
            className="w-full flex justify-center"
            style={{ animation: "authPaneFadeIn 360ms cubic-bezier(0.25, 1, 0.5, 1) both" }}
          >
            {children}
          </div>
        </div>

        {/* 装饰列 */}
        <div
          className={`hidden lg:flex w-1/2 relative overflow-hidden ${decorRight ? "order-2 lg:order-2" : "order-2 lg:order-1"}`}
          style={{
            background:
              "radial-gradient(700px 400px at 30% 0%, oklch(0.96 0.06 60 / 0.6), transparent 60%), linear-gradient(180deg, oklch(0.97 0.02 75), oklch(0.96 0.04 60 / 0.5))",
            borderLeft: decorRight ? "1px solid var(--line, oklch(0.86 0.018 75))" : "none",
            borderRight: !decorRight ? "1px solid var(--line, oklch(0.86 0.018 75))" : "none",
          }}
        >
          {/* 暖光晕 */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background: "radial-gradient(400px 300px at 80% 80%, oklch(0.55 0.16 35 / 0.18), transparent 60%)",
            }}
          />
          <DecorativePane isRegister={isRegister} />
        </div>
      </div>

      {/* 底部开发者署名 — 跨整屏 absolute 居中 */}
      <footer
        style={{
          position: "absolute",
          bottom: 12,
          left: 0,
          right: 0,
          textAlign: "center",
          fontSize: 11,
          color: "var(--ink-4, oklch(0.65 0.012 280))",
          fontFamily: "var(--font-mono, monospace)",
          letterSpacing: "0.04em",
          pointerEvents: "none",
          zIndex: 1,
        }}
      >
        <span style={{ pointerEvents: "auto" }}>
          Jamison⚡CodeNinja · v0.1.0 ·{" "}
          <Link
            href="/about"
            style={{
              color: "var(--ink-3, oklch(0.52 0.014 280))",
              textDecoration: "none",
              borderBottom: "1px dotted var(--ink-4)",
            }}
          >
            关于
          </Link>
        </span>
      </footer>

      <style jsx>{`
        @keyframes authPaneFadeIn {
          0% { opacity: 0; transform: translateY(6px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes authDecorFadeIn {
          0% { opacity: 0; transform: translateY(8px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @media (min-width: 1024px) {
          .auth-glass-shell {
            border-radius: 28px;
          }
        }
      `}</style>
    </div>
  );
}

/**
 * 装饰区:
 * - 顶部: Fraunces wordmark (✦ + doc-scorer) + 小字副标题
 * - 中部: mascot (AnimatedCharacters / DocCritique) — 完全不改动
 * - 底部: 衬线斜体引语
 */
function DecorativePane({ isRegister }: { isRegister: boolean }) {
  const shell = useAuthShell();

  return (
    <div
      className="relative z-10 w-full h-full flex flex-col justify-between"
      style={{ padding: "28px 32px 22px" }}
    >
      {/* 顶部 wordmark */}
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <span
          style={{
            fontFamily: "var(--font-display, 'Fraunces', Georgia, serif)",
            fontSize: 32,
            fontWeight: 400,
            letterSpacing: "-0.02em",
            display: "flex",
            alignItems: "baseline",
            gap: 8,
          }}
        >
          <AnimatedSparkle size={28} color="var(--terra, oklch(0.55 0.16 35))" />
          <Link href="/" style={{ color: "var(--ink, oklch(0.20 0.030 280))", textDecoration: "none" }}>
            doc-scorer
          </Link>
        </span>
        <span
          style={{
            fontFamily: "var(--font-mono, monospace)",
            fontSize: 11,
            letterSpacing: "0.20em",
            color: "var(--ink-3, oklch(0.52 0.014 280))",
            textTransform: "uppercase",
          }}
        >
          REQUIREMENTS · DOC REVIEW
        </span>
      </div>

      {/* 中部 mascot — 完全不变 */}
      <div
        key={isRegister ? "doccritique" : "fourchars"}
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "18px 0",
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

      {/* 底部衬线斜体引语 */}
      <div
        style={{
          fontFamily: "var(--font-display, 'Fraunces', Georgia, serif)",
          fontSize: 18,
          color: "var(--ink-2, oklch(0.34 0.022 280))",
          lineHeight: 1.5,
          fontStyle: "italic",
          borderTop: "1px solid var(--line, oklch(0.86 0.018 75))",
          paddingTop: 14,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
          <Sprig size={16} />
        </div>
        「教官读你的稿,不替你写完它。」
      </div>
    </div>
  );
}
