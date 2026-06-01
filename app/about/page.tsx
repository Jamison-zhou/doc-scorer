/**
 * /about — 关于页
 *
 * 公开访问（middleware PUBLIC_PATHS 包含 /about），未登录可看，无敏感数据。
 * 内容简洁：项目简介 + 开发者署名 + 版权 + 设计致辞。
 * 未来加协作者直接 append 到「开发者」段落。
 */

import Link from "next/link";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { TopNav } from "@/components/business/TopNav";
import { AnimatedSparkle } from "@/components/ui/AnimatedSparkle";

export const metadata = {
  title: "关于 · doc-scorer",
};

export default async function AboutPage() {
  const session = await auth();
  const profile = session?.user?.id
    ? await db.user.findUnique({
        where: { id: session.user.id },
        select: { avatar_url: true },
      })
    : null;

  const content = (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "48px 24px",
        background:
          "radial-gradient(900px 500px at 12% -10%, oklch(0.96 0.06 60 / 0.42), transparent 60%), radial-gradient(700px 500px at 88% 110%, oklch(0.94 0.05 280 / 0.32), transparent 60%), oklch(0.975 0.012 75)",
      }}
    >
      <div
        style={{
          maxWidth: 640,
          width: "100%",
          background: "oklch(1 0 0 / 0.7)",
          WebkitBackdropFilter: "blur(14px)",
          backdropFilter: "blur(14px)",
          border: "1px solid oklch(1 0 0 / 0.7)",
          borderRadius: 28,
          padding: "48px 56px",
          boxShadow:
            "0 1px 0 oklch(1 0 0 / 0.85) inset, 0 18px 48px oklch(0.20 0.04 280 / 0.06)",
        }}
      >
        {/* 标题 */}
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 6 }}>
          <AnimatedSparkle size={28} color="var(--terra, oklch(0.55 0.16 35))" />
          <h1
            style={{
              fontFamily: "var(--font-display, 'Fraunces', Georgia, serif)",
              fontSize: 32,
              fontWeight: 400,
              letterSpacing: "-0.02em",
              color: "var(--ink, oklch(0.20 0.030 280))",
              margin: 0,
            }}
          >
            doc-scorer
          </h1>
          <span
            style={{
              fontFamily: "var(--font-display, 'Fraunces', Georgia, serif)",
              fontSize: 18,
              fontStyle: "italic",
              color: "var(--ink-3, oklch(0.52 0.014 280))",
            }}
          >
            · The Atelier
          </span>
        </div>

        <p
          style={{
            fontFamily: "var(--font-mono, monospace)",
            fontSize: 11.5,
            letterSpacing: "0.16em",
            textTransform: "uppercase",
            color: "var(--ink-3, oklch(0.52 0.014 280))",
            marginTop: 0,
            marginBottom: 28,
          }}
        >
          REQUIREMENTS · DOC REVIEW
        </p>

        {/* 一句话简介 */}
        <p
          style={{
            fontFamily: "var(--font-display, 'Fraunces', Georgia, serif)",
            fontSize: 19,
            fontStyle: "italic",
            color: "var(--ink-2, oklch(0.34 0.022 280))",
            lineHeight: 1.6,
            margin: "0 0 36px",
            paddingLeft: 16,
            borderLeft: "2px solid var(--terra, oklch(0.55 0.16 35))",
          }}
        >
          售前需求确认单 AI 审稿工具 ——
          <br />
          教官读你的稿,不替你写完它。
        </p>

        {/* 开发者 */}
        <Section title="开发者">
          <p style={{ fontSize: 15, color: "var(--ink, oklch(0.20 0.030 280))", margin: "8px 0", lineHeight: 1.7 }}>
            Jamison<span style={{ color: "var(--terra, oklch(0.55 0.16 35))", margin: "0 2px" }}>⚡</span>CodeNinja
          </p>
        </Section>

        {/* 版本 */}
        <Section title="版本">
          <p
            style={{
              fontSize: 13,
              color: "var(--ink-2, oklch(0.34 0.022 280))",
              fontFamily: "var(--font-mono, monospace)",
              margin: "8px 0",
            }}
          >
            v0.1.0 · © 2026
          </p>
        </Section>

        {/* 设计语言 */}
        <Section title="设计">
          <p style={{ fontSize: 13.5, color: "var(--ink-2, oklch(0.34 0.022 280))", margin: "8px 0", lineHeight: 1.7 }}>
            Atelier 工坊调性 · Fraunces 衬线斜体 · 终端红 + 暖金 · 米白纸面
          </p>
        </Section>

        {/* 返回链接 */}
        <div style={{ marginTop: 40, textAlign: "center" }}>
          <Link
            href="/"
            style={{
              fontFamily: "var(--font-mono, monospace)",
              fontSize: 12,
              color: "var(--terra, oklch(0.55 0.16 35))",
              textDecoration: "none",
              letterSpacing: "0.04em",
            }}
          >
            ← 返回首页
          </Link>
        </div>
      </div>
    </div>
  );

  if (session?.user) {
    return (
      <>
        <TopNav
          userName={session.user.name ?? "用户"}
          userEmail={session.user.email ?? ""}
          userRole={session.user.role ?? "presales"}
          userAvatarUrl={profile?.avatar_url}
        />
        <main>{content}</main>
      </>
    );
  }

  return content;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 22 }}>
      <h2
        style={{
          fontFamily: "var(--font-mono, monospace)",
          fontSize: 10.5,
          letterSpacing: "0.18em",
          textTransform: "uppercase",
          color: "var(--ink-3, oklch(0.52 0.014 280))",
          fontWeight: 600,
          margin: "0 0 4px",
        }}
      >
        {title}
      </h2>
      {children}
    </div>
  );
}
