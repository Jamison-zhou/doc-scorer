/**
 * /admin/onboarding —— 新人导览 (R4 product_new)
 *
 * Server Component. 权限: module:onboarding
 *
 * 教育导向 4 课 + 学习进度
 * 第 1 课: 介绍需求单 + 展示 5 个高分案例
 * 第 2 课: 团队最常见错误 (Top 5 issue 类型)
 * 第 3 课: 标准模块库 Top 5
 * 第 4 课: 如何使用 doc-scorer (静态步骤)
 * 进度: 显示 onboarded_at + 完成按钮
 */

import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/platform/auth";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import type { Session } from "next-auth";
import { OnboardingCompleteButton } from "@/components/admin/OnboardingCompleteButton";

export const dynamic = "force-dynamic";

async function fetchOnboardingData(userId: string) {
  const [user, topCases, topModules] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: { onboarded_at: true, name: true },
    }),
    // 高分案例: outcome=standard, 取最近 5 条
    db.projectCase.findMany({
      where: { outcome: "standard" },
      orderBy: { created_at: "desc" },
      take: 5,
      select: {
        id: true,
        title: true,
        client_name: true,
        industry_tag: true,
        created_at: true,
      },
    }),
    // 高频标准模块 Top 5
    db.standardModule.findMany({
      where: { is_active: true },
      orderBy: { promoted_at: "desc" },
      take: 5,
      select: {
        id: true,
        name: true,
        description: true,
        candidate: { select: { reuse_count: true } },
      },
    }),
  ]);

  // Top 5 issue 类型: 从 DetectionRun.detection_report 聚合 issue_type
  // detection_report 是 Json, 用 raw query 提取
  const topIssues = await db.$queryRaw<Array<{ issue_type: string; cnt: bigint }>>`
    SELECT
      elem->>'issue_type' AS issue_type,
      COUNT(*)::bigint AS cnt
    FROM "DetectionRun",
         jsonb_array_elements(
           CASE
             WHEN jsonb_typeof(detection_report->'issues') = 'array'
             THEN detection_report->'issues'
             ELSE '[]'::jsonb
           END
         ) AS elem
    WHERE detection_report IS NOT NULL
      AND elem->>'issue_type' IS NOT NULL
    GROUP BY 1
    ORDER BY cnt DESC
    LIMIT 5
  `.catch(() => [] as Array<{ issue_type: string; cnt: bigint }>);

  return {
    user,
    topCases,
    topModules: topModules
      .slice()
      .sort((a, b) => (b.candidate?.reuse_count ?? 0) - (a.candidate?.reuse_count ?? 0)),
    topIssues,
  };
}

export default async function AdminOnboardingPage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");

  const a = await requirePermission("module:onboarding");
  if (!a.ok) redirect("/admin");

  const data = await fetchOnboardingData(session.user.id as string);
  const isCompleted = !!data.user?.onboarded_at;

  return (
    <div className="page">
      {/* 欢迎区 */}
      <div className="page-head">
        <div>
          <h1 className="page-title">
            欢迎加入, {data.user?.name ?? "新成员"}!
          </h1>
          <p className="page-sub">
            这里是你快速理解售前需求单 + 团队质量现状的入口
          </p>
        </div>
        {isCompleted && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              color: "var(--ok)",
              fontSize: 13,
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: "var(--ok)",
                display: "inline-block",
              }}
            />
            已完成导览 ·{" "}
            {data.user!.onboarded_at!.toLocaleDateString("zh-CN")}
          </div>
        )}
      </div>

      {/* 课程进度条 */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 8,
          marginBottom: 24,
        }}
      >
        {["第 1 课", "第 2 课", "第 3 课", "第 4 课"].map((label, i) => (
          <div
            key={i}
            style={{
              padding: "8px 12px",
              borderRadius: 6,
              background: "var(--surface-2)",
              border: "1px solid var(--line)",
              fontSize: 12,
              color: "var(--ink-2)",
              textAlign: "center",
            }}
          >
            {label}
          </div>
        ))}
      </div>

      {/* 第 1 课: 售前需求单是啥 */}
      <LessonCard index={1} title="售前需求单是啥?">
        <p style={{ fontSize: 13, color: "var(--ink-2)", lineHeight: 1.7, marginBottom: 16 }}>
          售前需求单是销售和技术团队在项目立项阶段与客户沟通后整理的文档,
          记录客户的核心诉求、场景描述、技术约束和交付预期。
          它直接决定项目能否顺利交付——需求写得越清晰, 后期返工越少。
        </p>
        <p style={{ fontSize: 13, color: "var(--ink-2)", lineHeight: 1.7, marginBottom: 16 }}>
          doc-scorer 会自动检测需求单的质量, 找出&ldquo;承诺但没有交付标准&rdquo;、
          &ldquo;技术指标模糊&rdquo;、&ldquo;验收条件缺失&rdquo;等问题, 帮你在项目开始前就识别风险。
        </p>
        {topCases5(data.topCases)}
      </LessonCard>

      {/* 第 2 课: 团队最常见错误 */}
      <LessonCard index={2} title="团队最常见错误">
        <p style={{ fontSize: 13, color: "var(--ink-2)", lineHeight: 1.7, marginBottom: 16 }}>
          下面是团队历史案例中出现频率最高的 5 类问题——看清楚这些, 你就能在写需求单时主动规避:
        </p>
        {data.topIssues.length === 0 ? (
          <p className="muted" style={{ fontSize: 13 }}>
            暂无足够历史数据, 多跑几份报告后会自动填充
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {data.topIssues.map((issue, idx) => (
              <div
                key={idx}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "10px 14px",
                  background: "var(--surface-2)",
                  borderRadius: 6,
                  border: "1px solid var(--line)",
                }}
              >
                <span
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: "50%",
                    background: idx === 0 ? "var(--high)" : idx === 1 ? "var(--warn)" : "var(--line)",
                    color: idx < 2 ? "#fff" : "var(--ink-2)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11,
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  {idx + 1}
                </span>
                <span style={{ flex: 1, fontSize: 13, color: "var(--ink-1)" }}>
                  {issue.issue_type}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    color: "var(--ink-3)",
                    fontFamily: "var(--font-mono)",
                  }}
                >
                  {Number(issue.cnt)} 次
                </span>
                <Link
                  href={`/admin/cases?issue_type=${encodeURIComponent(issue.issue_type)}`}
                  style={{ fontSize: 12, color: "var(--accent)" }}
                >
                  看案例 →
                </Link>
              </div>
            ))}
          </div>
        )}
      </LessonCard>

      {/* 第 3 课: 标准模块库 */}
      <LessonCard index={3} title="标准模块库">
        <p style={{ fontSize: 13, color: "var(--ink-2)", lineHeight: 1.7, marginBottom: 16 }}>
          标准模块是团队从 199 份历史需求单中提炼出的&ldquo;可复用方案片段&rdquo;。
          写需求单时引用标准模块, 可以大幅减少遗漏和返工。
          以下是使用最频繁的 5 个模块:
        </p>
        {data.topModules.length === 0 ? (
          <p className="muted" style={{ fontSize: 13 }}>暂无标准模块, 请联系 standards_pm 维护</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {data.topModules.map((m, idx) => (
              <div
                key={m.id}
                style={{
                  padding: "12px 14px",
                  background: "var(--surface-2)",
                  borderRadius: 6,
                  border: "1px solid var(--line)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: 4,
                  }}
                >
                  <span style={{ fontWeight: 600, fontSize: 13 }}>
                    <span style={{ color: "var(--ink-3)", marginRight: 6 }}>{idx + 1}.</span>
                    {m.name}
                  </span>
                  {m.candidate?.reuse_count != null && (
                    <span style={{ fontSize: 11, color: "var(--ink-3)" }}>
                      出现 {m.candidate.reuse_count} 次
                    </span>
                  )}
                </div>
                <p
                  style={{
                    fontSize: 12,
                    color: "var(--ink-3)",
                    margin: 0,
                    overflow: "hidden",
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                  }}
                >
                  {m.description.slice(0, 120)}{m.description.length > 120 ? "…" : ""}
                </p>
                <Link
                  href="/admin/standard-modules"
                  style={{ fontSize: 12, color: "var(--accent)", marginTop: 6, display: "inline-block" }}
                >
                  查看详情 →
                </Link>
              </div>
            ))}
          </div>
        )}
      </LessonCard>

      {/* 第 4 课: 上手 doc-scorer */}
      <LessonCard index={4} title="上手 doc-scorer">
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {[
            {
              step: "01",
              title: "上传需求单",
              desc: "在业务端首页点击「上传文档」, 选择 .docx 格式的需求确认单, 系统会自动解析全文。",
            },
            {
              step: "02",
              title: "等待检测完成",
              desc: "AI 会自动执行多轮检测 (提取需求点 → 全文综述 → 承诺闭环检查), 通常 30-90 秒完成。",
            },
            {
              step: "03",
              title: "查看报告",
              desc: "检测完成后进入报告页, 可以看到总分、问题列表、改写建议。重点关注「高风险」标红问题。",
            },
            {
              step: "04",
              title: "对照标准模块优化",
              desc: "根据报告建议, 回到需求单中补充缺失的内容。可以参考标准模块库的模板套用。",
            },
            {
              step: "05",
              title: "分享给团队",
              desc: "优化后的需求单可以导出 PDF 或发送报告链接, 在团队 standup 中对齐风险点。",
            },
          ].map((item) => (
            <div
              key={item.step}
              style={{
                display: "flex",
                gap: 14,
                padding: "12px 14px",
                background: "var(--surface-2)",
                borderRadius: 6,
                border: "1px solid var(--line)",
              }}
            >
              <span
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 6,
                  background: "var(--accent)",
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 12,
                  fontWeight: 700,
                  flexShrink: 0,
                  fontFamily: "var(--font-mono)",
                }}
              >
                {item.step}
              </span>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>
                  {item.title}
                </div>
                <div style={{ fontSize: 12, color: "var(--ink-3)", lineHeight: 1.6 }}>
                  {item.desc}
                </div>
              </div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 16 }}>
          <Link
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "8px 16px",
              background: "var(--accent)",
              color: "#fff",
              borderRadius: 6,
              fontSize: 13,
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            立即上传第一份需求单 →
          </Link>
        </div>
      </LessonCard>

      {/* 学习进度 */}
      <div
        className="panel"
        style={{
          marginTop: 16,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
        }}
      >
        <div>
          <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>学习进度</div>
          {isCompleted ? (
            <div style={{ fontSize: 13, color: "var(--ok)" }}>
              已完成导览 · {data.user!.onboarded_at!.toLocaleString("zh-CN", { hour12: false })}
            </div>
          ) : (
            <div style={{ fontSize: 13, color: "var(--ink-3)" }}>
              读完以上 4 课后, 点击右侧按钮标记完成
            </div>
          )}
        </div>
        <OnboardingCompleteButton isCompleted={isCompleted} />
      </div>
    </div>
  );
}

/* ---- 子组件 ---- */

function LessonCard({
  index,
  title,
  children,
}: {
  index: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="panel" style={{ marginBottom: 16 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 16,
          paddingBottom: 12,
          borderBottom: "1px solid var(--line)",
        }}
      >
        <span
          style={{
            width: 28,
            height: 28,
            borderRadius: 6,
            background: "var(--accent)",
            color: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 13,
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          {index}
        </span>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{title}</h3>
      </div>
      {children}
    </div>
  );
}

function topCases5(
  cases: Array<{
    id: string;
    title: string;
    client_name: string | null;
    industry_tag: string | null;
    created_at: Date;
  }>
) {
  if (cases.length === 0) {
    return (
      <p className="muted" style={{ fontSize: 13 }}>
        暂无高分案例, 跑几份文档后会自动出现
      </p>
    );
  }
  return (
    <div>
      <div style={{ fontSize: 12, color: "var(--ink-3)", marginBottom: 10 }}>
        以下是 5 个高分 (outcome=standard) 的真实案例:
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {cases.map((c) => (
          <Link
            key={c.id}
            href={`/admin/cases/${c.id}`}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "8px 12px",
              background: "var(--surface-2)",
              borderRadius: 6,
              border: "1px solid var(--line)",
              textDecoration: "none",
              color: "inherit",
            }}
          >
            <span style={{ fontSize: 13, color: "var(--ink-1)" }}>{c.title}</span>
            <span style={{ fontSize: 11, color: "var(--ink-3)" }}>
              {c.client_name ?? "—"} · {c.created_at.toLocaleDateString("zh-CN")}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
