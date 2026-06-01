"use client";

/**
 * OnboardingGuide —— 业务端首次登录引导浮窗
 *
 * 4 步 modal, 给从未用过 doc-scorer 的售前同事一个最小教学。
 * 仅当 onboardedAt === null 时显示 (server component 传入)。
 * 用户点"我已了解"后 POST /api/me/onboard, 落 onboarded_at, 关闭。
 *
 * 设计: 居中玻璃壳 modal, 不做 spotlight 高亮 (复杂度过高且容易跟首页布局打架)。
 */

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface OnboardingGuideProps {
  onboardedAt: Date | string | null;
}

interface Step {
  title: string;
  body: React.ReactNode;
}

const STEPS: Step[] = [
  {
    title: "欢迎使用 doc-scorer",
    body: (
      <>
        <p>这是一个 AI 审稿工具,把你的售前需求确认单 (.docx) 拖进来,几十秒返回:</p>
        <ul>
          <li>评分 (A/B/C/D 四档,0-100 分)</li>
          <li>问题清单 (按章节分组,标记高/中/低严重度)</li>
          <li>整体审阅意见 (含改进方向)</li>
        </ul>
      </>
    ),
  },
  {
    title: "上传你的第一份稿子",
    body: (
      <>
        <p>首页中央的<b>大方框</b>就是上传区:</p>
        <ul>
          <li>把 .docx 文件拖进去 (或点击选择)</li>
          <li>大小限 10 MB</li>
          <li>仅支持 .docx (Word 2007 以后版本)</li>
        </ul>
        <p>上传后会自动开始检测,30 秒-2 分钟出结果。</p>
      </>
    ),
  },
  {
    title: "看懂检测报告",
    body: (
      <>
        <p>报告页含三块内容:</p>
        <ul>
          <li><b>评分圆环</b>:整体得分 + 等级 (A 优秀 / B 良好 / C 一般 / D 较差)</li>
          <li><b>严重度分布</b>:高/中/低 三档问题数量</li>
          <li><b>综合审稿报告</b>:按章节展开的具体问题与建议</li>
        </ul>
        <p>每条问题点开能看到 LLM 给的具体改写建议。</p>
      </>
    ),
  },
  {
    title: "其他功能",
    body: (
      <>
        <ul>
          <li><b>历史</b>:右上头像下拉点&quot;我的历史&quot;,查看以往所有稿子</li>
          <li><b>修订验证</b>:第二次上传时,系统通过上一版 run 关联(或 URL 参数 <code>?prev=</code>)进入验证模式,只检查老问题是否解决</li>
          <li><b>每日配额</b>:售前默认每日 20 次检测,顶部 pill 显示今日<b>已用/上限</b>,剩余次数见首页或账号设置</li>
          <li><b>账号设置</b>:头像下拉可改头像、密码,并查看用量统计</li>
        </ul>
        <p>更详细的使用说明可访问 <Link href="/help" style={{ color: "var(--terra)" }}>帮助页</Link>。</p>
      </>
    ),
  },
];

export function OnboardingGuide({ onboardedAt }: OnboardingGuideProps) {
  const router = useRouter();
  const [open, setOpen] = React.useState(onboardedAt === null);
  const [step, setStep] = React.useState(0);
  const [submitting, setSubmitting] = React.useState(false);

  if (!open) return null;

  const isLast = step === STEPS.length - 1;
  const cur = STEPS[step];

  const finish = async () => {
    setSubmitting(true);
    try {
      await fetch("/api/me/onboard", { method: "POST" });
    } catch {
      // 网络失败也不阻断 — 用户体验优先, onboarded_at 下次再试或手动调
    } finally {
      setOpen(false);
      // Next 14 router cache 默认缓存 RSC payload 30s。点完后切到 /admin 再回 /
      // 时, 缓存的 RSC 里 onboardedAt 还是 null, 浮窗会重新挂载弹出。
      // refresh() 强制 client 重拉 RSC, 拿到 onboarded_at = NOW() 后不再弹。
      router.refresh();
    }
  };

  const skip = () => {
    // 跳过 = 也标记 onboarded (不再弹), 行为同 finish
    void finish();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "oklch(0.20 0.04 280 / 0.36)",
        backdropFilter: "blur(4px)",
        WebkitBackdropFilter: "blur(4px)",
        padding: 24,
      }}
    >
      <div
        style={{
          maxWidth: 520,
          width: "100%",
          background: "oklch(1 0 0 / 0.95)",
          WebkitBackdropFilter: "blur(14px)",
          backdropFilter: "blur(14px)",
          border: "1px solid oklch(1 0 0 / 0.7)",
          borderRadius: 24,
          padding: "32px 36px 24px",
          boxShadow: "0 24px 60px oklch(0.20 0.04 280 / 0.18)",
        }}
      >
        {/* 进度条 */}
        <div style={{ display: "flex", gap: 6, marginBottom: 20 }}>
          {STEPS.map((_, i) => (
            <div
              key={i}
              style={{
                flex: 1,
                height: 3,
                borderRadius: 2,
                background: i <= step ? "var(--terra, oklch(0.55 0.16 35))" : "var(--line, oklch(0.86 0.018 75))",
                transition: "background 200ms",
              }}
            />
          ))}
        </div>

        {/* eyebrow */}
        <div
          style={{
            fontFamily: "var(--font-mono, monospace)",
            fontSize: 11,
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            color: "var(--ink-3, oklch(0.52 0.014 280))",
            marginBottom: 8,
          }}
        >
          第 {step + 1} 步 / 共 {STEPS.length} 步
        </div>

        {/* 标题 */}
        <h2
          id="onboarding-title"
          style={{
            fontFamily: "var(--font-display, 'Fraunces', Georgia, serif)",
            fontSize: 24,
            fontWeight: 400,
            letterSpacing: "-0.01em",
            color: "var(--ink, oklch(0.20 0.030 280))",
            margin: "0 0 16px",
          }}
        >
          {cur.title}
        </h2>

        {/* 正文 */}
        <div
          style={{
            fontSize: 14,
            lineHeight: 1.7,
            color: "var(--ink-2, oklch(0.34 0.022 280))",
          }}
        >
          {cur.body}
        </div>

        {/* 操作区 */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginTop: 28,
            paddingTop: 18,
            borderTop: "1px solid var(--line, oklch(0.86 0.018 75))",
          }}
        >
          <button
            type="button"
            onClick={skip}
            disabled={submitting}
            style={{
              fontSize: 12.5,
              color: "var(--ink-3, oklch(0.52 0.014 280))",
              background: "transparent",
              border: "none",
              cursor: submitting ? "wait" : "pointer",
              padding: "6px 0",
            }}
          >
            跳过引导
          </button>

          <div style={{ display: "flex", gap: 8 }}>
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                disabled={submitting}
                style={btnSecondaryStyle}
              >
                上一步
              </button>
            )}
            {!isLast ? (
              <button
                type="button"
                onClick={() => setStep((s) => s + 1)}
                style={btnPrimaryStyle}
              >
                下一步 →
              </button>
            ) : (
              <button
                type="button"
                onClick={finish}
                disabled={submitting}
                style={btnPrimaryStyle}
              >
                {submitting ? "保存中..." : "我已了解"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const btnPrimaryStyle: React.CSSProperties = {
  fontSize: 13,
  fontWeight: 500,
  color: "var(--paper, oklch(0.975 0.012 75))",
  background: "var(--ink, oklch(0.20 0.030 280))",
  border: "none",
  borderRadius: 999,
  padding: "10px 20px",
  cursor: "pointer",
  transition: "background 160ms",
};

const btnSecondaryStyle: React.CSSProperties = {
  fontSize: 13,
  fontWeight: 500,
  color: "var(--ink-2, oklch(0.34 0.022 280))",
  background: "transparent",
  border: "1px solid var(--line, oklch(0.86 0.018 75))",
  borderRadius: 999,
  padding: "10px 20px",
  cursor: "pointer",
};
