/**
 * /admin/ops —— 系统运维 (R5 admin)
 *
 * Server Component. 权限: module:ops
 *
 * 系统状态卡 (3 个) / 30 天技术指标 / 错误聚合 (24h) / 慢查询占位 banner
 */

import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/platform/auth";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import type { Session } from "next-auth";

export const dynamic = "force-dynamic";
export const revalidate = 30;

async function fetchOpsData() {
  const since30 = new Date(Date.now() - 30 * 86_400_000);
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [
    activeLLM,
    lastLLMCall,
    runs30,
    completedRuns30,
    failedRuns30,
    llmAgg30,
    errorsByStage24h,
  ] = await Promise.all([
    db.lLMConfig.findFirst({
      where: { is_active: true },
      select: { name: true, provider: true, api_protocol: true, model: true },
    }),
    db.lLMCallTrace.findFirst({
      orderBy: { called_at: "desc" },
      select: { called_at: true, error: true },
    }),
    db.detectionRun.count({
      where: { started_at: { gte: since30 } },
    }),
    db.detectionRun.findMany({
      where: {
        status: "completed",
        started_at: { gte: since30 },
        completed_at: { not: null },
      },
      select: { started_at: true, completed_at: true },
    }),
    db.detectionRun.count({
      where: { status: "failed", started_at: { gte: since30 } },
    }),
    db.lLMCallTrace.aggregate({
      where: { called_at: { gte: since30 } },
      _sum: { tokens_input: true, tokens_output: true },
      _count: { _all: true },
    }),
    // Raw query: groupBy + orderBy _count 跨版本有 TS 类型问题,用 raw 避开
    db.$queryRaw<Array<{ stage: string; cnt: bigint }>>`
      SELECT stage, COUNT(*)::bigint AS cnt
        FROM "LLMCallTrace"
       WHERE called_at >= ${since24h}
         AND error IS NOT NULL
       GROUP BY stage
       ORDER BY cnt DESC
    `,
  ]);

  // P50 / P95 计算
  const elapsed = completedRuns30
    .map((r) => r.completed_at!.getTime() - r.started_at!.getTime())
    .sort((a, b) => a - b);
  const pct = (p: number) =>
    elapsed.length === 0 ? 0 : elapsed[Math.floor(elapsed.length * p)] ?? 0;
  const p50 = pct(0.5);
  const p95 = pct(0.95);
  const failRate = runs30 > 0 ? (failedRuns30 / runs30) * 100 : 0;

  // AI 配置状态
  let aiStatus: { kind: "ok" | "warn" | "bad"; line: string };
  if (!activeLLM) {
    aiStatus = { kind: "bad", line: "未启用任何配置 — 检测流程无法运行" };
  } else {
    const protoLabel =
      activeLLM.api_protocol === "anthropic" ? "Anthropic API" : "OpenAI 兼容";
    const recentFail =
      lastLLMCall && lastLLMCall.error
        ? `· 最近一次调用失败 (${lastLLMCall.called_at
            .toLocaleString("zh-CN", { hour12: false })
            .slice(5, 16)})`
        : "";
    aiStatus = {
      kind: recentFail ? "warn" : "ok",
      line: `${activeLLM.name} · ${protoLabel} · ${activeLLM.model}${recentFail ? " " + recentFail : ""}`,
    };
  }

  return {
    aiStatus,
    runs30,
    p50,
    p95,
    failRate,
    llmCalls30: llmAgg30._count._all,
    tokensIn30: Number(llmAgg30._sum.tokens_input ?? 0),
    tokensOut30: Number(llmAgg30._sum.tokens_output ?? 0),
    errorsByStage24h,
    lastLLMCall,
  };
}

export default async function AdminOpsPage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");

  const a = await requirePermission("module:ops");
  if (!a.ok) redirect("/admin");

  const data = await fetchOpsData();

  const totalErrors24h = data.errorsByStage24h.reduce(
    (s, r) => s + Number(r.cnt),
    0
  );

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">系统运维</h1>
          <p className="page-sub">服务健康 · 技术指标 · 错误聚合</p>
        </div>
        <div style={{ fontSize: 12, color: "var(--ink-3)" }}>
          数据实时拉取 · 页面自动 30s 缓存
        </div>
      </div>

      {/* 系统状态卡 */}
      <div className="section-title">系统状态</div>
      <div
        style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 24 }}
      >
        <StatusCard ok title="API 服务" line="服务端正常响应" />
        <StatusCard ok title="数据库" line="Postgres · 在线" />
        <StatusCard
          ok={data.aiStatus.kind === "ok"}
          warn={data.aiStatus.kind === "warn"}
          bad={data.aiStatus.kind === "bad"}
          title="AI 配置"
          line={data.aiStatus.line}
          href="/admin/llm"
        />
      </div>

      {/* 30 天技术指标 */}
      <div className="panel" style={{ marginBottom: 16 }}>
        <h3 style={{ marginBottom: 16 }}>
          30 天技术指标
          <span className="right muted" style={{ fontWeight: 400, fontSize: 12 }}>
            近 30 天
          </span>
        </h3>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: 12,
            marginBottom: 16,
          }}
        >
          <MetricCell label="检测次数" value={data.runs30.toLocaleString()} unit="次" />
          <MetricCell
            label="P50 耗时"
            value={(data.p50 / 1000).toFixed(1)}
            unit="s"
            warn={data.p50 > 30_000}
          />
          <MetricCell
            label="P95 耗时"
            value={(data.p95 / 1000).toFixed(1)}
            unit="s"
            warn={data.p95 > 90_000}
          />
          <MetricCell
            label="失败率"
            value={data.failRate.toFixed(1)}
            unit="%"
            warn={data.failRate > 10}
            bad={data.failRate > 30}
          />
        </div>
        <div
          style={{
            borderTop: "1px solid var(--line)",
            paddingTop: 16,
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 12,
          }}
        >
          <MetricCell label="LLM 调用次数" value={data.llmCalls30.toLocaleString()} unit="次" />
          <MetricCell
            label="输入 Tokens"
            value={fmtTokens(data.tokensIn30)}
            unit=""
          />
          <MetricCell
            label="输出 Tokens"
            value={fmtTokens(data.tokensOut30)}
            unit=""
          />
        </div>
      </div>

      {/* 错误聚合 近 24h */}
      <div className="panel" style={{ marginBottom: 16 }}>
        <h3 style={{ marginBottom: 16 }}>
          错误聚合 · 近 24h
          <span className="right">
            {totalErrors24h > 0 ? (
              <span style={{ fontSize: 12, color: "var(--high)" }}>
                共 {totalErrors24h} 条错误
              </span>
            ) : (
              <span style={{ fontSize: 12, color: "var(--ok)" }}>✓ 无错误</span>
            )}
          </span>
        </h3>
        {data.errorsByStage24h.length === 0 ? (
          <p style={{ fontSize: 13, color: "var(--ok)" }}>近 24 小时无 LLM 调用错误</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--line)" }}>
                <Th>阶段 (stage)</Th>
                <Th align="right">错误次数</Th>
                <Th align="right">占比</Th>
              </tr>
            </thead>
            <tbody>
              {data.errorsByStage24h.map((r) => (
                <tr key={r.stage} style={{ borderBottom: "1px solid var(--line)" }}>
                  <Td>
                    <code
                      style={{
                        background: "var(--surface-2)",
                        padding: "1px 5px",
                        borderRadius: 3,
                        fontSize: 12,
                      }}
                    >
                      {r.stage}
                    </code>
                  </Td>
                  <Td align="right" mono>
                    {Number(r.cnt)}
                  </Td>
                  <Td align="right" muted>
                    {totalErrors24h > 0
                      ? `${Math.round((Number(r.cnt) / totalErrors24h) * 100)}%`
                      : "—"}
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* 慢查询占位 */}
      <div
        style={{
          padding: "16px 18px",
          background: "var(--surface-2)",
          border: "1px dashed var(--line)",
          borderRadius: 8,
          display: "flex",
          alignItems: "center",
          gap: 12,
          color: "var(--ink-3)",
          fontSize: 13,
        }}
      >
        <span style={{ fontSize: 18 }}>🚧</span>
        <div>
          <span style={{ fontWeight: 600, color: "var(--ink-2)" }}>慢查询 · 待接入观测平台</span>
          <span style={{ marginLeft: 8 }}>
            接入 Sentry / OpenTelemetry 后, 此处将展示 P95 慢查询列表和 DB 链路追踪。
          </span>
        </div>
      </div>
    </div>
  );
}

/* ---- 子组件 ---- */

function StatusCard({
  ok,
  warn,
  bad,
  title,
  line,
  href,
}: {
  ok?: boolean;
  warn?: boolean;
  bad?: boolean;
  title: string;
  line: string;
  href?: string;
}) {
  const color = ok
    ? "var(--ok)"
    : warn
    ? "var(--warn)"
    : bad
    ? "var(--high)"
    : "var(--ink-3)";
  const inner = (
    <>
      <div className="flex ac gap8" style={{ marginBottom: 6 }}>
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: color,
          }}
        />
        <b style={{ fontSize: 12.5 }}>{title}</b>
      </div>
      <div className="muted" style={{ fontSize: 11.5 }}>
        {line}
      </div>
    </>
  );
  if (href) {
    return (
      <Link
        href={href}
        className="panel"
        style={{
          padding: "12px 14px",
          textDecoration: "none",
          color: "inherit",
          display: "block",
          cursor: "pointer",
        }}
      >
        {inner}
      </Link>
    );
  }
  return (
    <div className="panel" style={{ padding: "12px 14px" }}>
      {inner}
    </div>
  );
}

function MetricCell({
  label,
  value,
  unit,
  warn,
  bad,
}: {
  label: string;
  value: string;
  unit: string;
  warn?: boolean;
  bad?: boolean;
}) {
  const color = bad ? "var(--high)" : warn ? "var(--warn)" : undefined;
  return (
    <div>
      <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>
        {label}
      </div>
      <div
        className="mono tnum"
        style={{ fontSize: 20, fontWeight: 700, color }}
      >
        {value}
        {unit && (
          <span style={{ fontSize: 12, color: "var(--ink-3)", marginLeft: 2 }}>
            {unit}
          </span>
        )}
      </div>
    </div>
  );
}

function Th({
  children,
  align,
}: {
  children?: React.ReactNode;
  align?: "right" | "left";
}) {
  return (
    <th
      style={{
        textAlign: align ?? "left",
        padding: "6px 8px",
        fontSize: 11,
        fontWeight: 600,
        color: "var(--ink-3)",
        textTransform: "uppercase",
        letterSpacing: "0.05em",
      }}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  align,
  muted,
  mono,
}: {
  children?: React.ReactNode;
  align?: "right" | "left";
  muted?: boolean;
  mono?: boolean;
}) {
  return (
    <td
      style={{
        textAlign: align ?? "left",
        padding: "8px 8px",
        color: muted ? "var(--ink-3)" : undefined,
        fontFamily: mono ? "var(--font-mono)" : undefined,
      }}
    >
      {children}
    </td>
  );
}

function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}
