/**
 * /admin/settings — 系统设置 (P5 简版,只读)
 *
 * 当前阶段:展示 .env / 数据库当前生效的关键配置 + 操作指引。
 * 未来:可改为 SystemSetting 表 + admin 编辑(影响 hotpath 不需重启)。
 */

import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { hasPermission } from "@/lib/platform/permissions";
import { redirect } from "next/navigation";
import type { Session } from "next-auth";

export const dynamic = "force-dynamic";

async function loadInfo() {
  const [activeLlm, userCount, caseCount, runCount, llmCfgCount] = await Promise.all([
    db.lLMConfig.findFirst({
      where: { is_active: true },
      select: { id: true, name: true, provider: true, model: true, base_url: true, temperature: true, timeout_ms: true },
    }),
    db.user.count(),
    db.projectCase.count(),
    db.detectionRun.count(),
    db.lLMConfig.count(),
  ]);
  return {
    activeLlm,
    userCount, caseCount, runCount, llmCfgCount,
    env: {
      NODE_ENV: process.env.NODE_ENV ?? "(unset)",
      MAX_UPLOAD_BYTES: process.env.MAX_UPLOAD_BYTES ?? "10485760 (10MB default)",
      DEFAULT_DAILY_QUOTA: process.env.DEFAULT_DAILY_QUOTA ?? "100 (default)",
      RATE_LIMIT_LLM_PER_MIN: process.env.RATE_LIMIT_LLM_PER_MIN ?? "60 (default)",
      LLM_PROVIDER: process.env.LLM_PROVIDER ?? "(auto)",
      XIAOMI_DEFAULT_MODEL: process.env.XIAOMI_DEFAULT_MODEL ?? "(unset)",
      DATABASE_URL: process.env.DATABASE_URL?.replace(/:[^:@]+@/, ":***@") ?? "(unset)",
      UPLOAD_DIR: process.env.UPLOAD_DIR ?? "./uploads (default)",
    },
  };
}

export default async function AdminSettingsPage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (!hasPermission(session, "module:settings")) redirect("/");

  const info = await loadInfo();

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>STUDIO · 系统设置</span>
          </div>
          <h1 className="page-title at-h2" style={{ fontFamily: "var(--font-display)", marginTop: 4 }}>系统设置</h1>
          <p className="page-sub" style={{ color: "var(--ink-3)", fontFamily: "var(--font-mono)", fontSize: 11.5 }}>
            当前生效的配置(只读) · AI 配置在{" "}
            <a href="/admin/llm" style={{ color: "var(--terra)" }}>AI 配置</a> 页编辑后即时生效
          </p>
        </div>
      </div>

      {/* DB KPI strip */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 22 }}>
        {[
          { label: "用户数", num: info.userCount },
          { label: "检测记录数", num: info.runCount },
          { label: "项目案例数", num: info.caseCount },
          { label: "AI 配置数", num: info.llmCfgCount },
        ].map((k) => (
          <div key={k.label} className="at-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div className="at-card-eyebrow">{k.label}</div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 44, lineHeight: 1, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", color: "var(--terra)" }}>
              {k.num.toLocaleString()}
            </div>
          </div>
        ))}
      </div>

      {/* Active LLM */}
      <div className="at-eyebrow" style={{ marginBottom: 10 }}>
        <span className="at-eyebrow-rule" />
        <span>当前启用的 AI 配置</span>
      </div>
      {info.activeLlm ? (
        <div className="at-card" style={{ padding: "18px 22px", marginBottom: 20 }}>
          <div style={{ display: "grid", gridTemplateColumns: "110px 1fr", gap: "10px 18px", fontSize: 13 }}>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, color: "var(--ink-3)", letterSpacing: "0.14em", textTransform: "uppercase", paddingTop: 2 }}>配置名称</span>
            <span style={{ fontFamily: "var(--font-display)", fontSize: 18 }}>{info.activeLlm.name}</span>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, color: "var(--ink-3)", letterSpacing: "0.14em", textTransform: "uppercase", paddingTop: 2 }}>服务商</span>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 12.5 }}>{info.activeLlm.provider}</span>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, color: "var(--ink-3)", letterSpacing: "0.14em", textTransform: "uppercase", paddingTop: 2 }}>模型</span>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 12.5, color: "var(--terra)", fontWeight: 600 }}>{info.activeLlm.model}</span>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, color: "var(--ink-3)", letterSpacing: "0.14em", textTransform: "uppercase", paddingTop: 2 }}>接入地址</span>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, color: "var(--ink-2)" }}>{info.activeLlm.base_url ?? "(用服务商默认地址)"}</span>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, color: "var(--ink-3)", letterSpacing: "0.14em", textTransform: "uppercase", paddingTop: 2 }}>温度 / 超时</span>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, color: "var(--ink-2)" }}>{info.activeLlm.temperature} / {info.activeLlm.timeout_ms}ms</span>
          </div>
        </div>
      ) : (
        <div style={{ marginBottom: 20, background: "var(--terra-soft)", border: "1px solid oklch(0.85 0.08 35)", borderRadius: "var(--r-md)", padding: "10px 16px", color: "var(--terra)", fontSize: 13 }}>
          没有启用中的 AI 配置。请到 AI 配置页创建并启用一条,否则检测无法运行。
        </div>
      )}

      {/* env */}
      <div className="at-eyebrow" style={{ marginBottom: 10 }}>
        <span className="at-eyebrow-rule" />
        <span>环境变量(只读)</span>
      </div>
      <div className="at-card table-wrap" style={{ padding: 0, overflow: "hidden", marginBottom: 20 }}>
        <table className="at-tbl tbl">
          <thead>
            <tr><th style={{ width: "30%" }}>变量名</th><th>当前值</th></tr>
          </thead>
          <tbody>
            {Object.entries(info.env).map(([k, v]) => (
              <tr key={k}>
                <td style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, color: "var(--ink-2)" }}>{k}</td>
                <td style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, color: v.includes("unset") || v.includes("default") ? "var(--ink-3)" : "var(--terra)" }}>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ fontSize: 11.5, color: "var(--ink-3)", lineHeight: 1.6, fontFamily: "var(--font-mono)" }}>
        · 后续优化方向:把上传大小上限、默认每日配额等参数挪到数据库持久化,管理员编辑后即时生效,不需要重启服务。当前阶段先保持只读简版。
      </div>
    </div>
  );
}

function Kpi({ label, num }: { label: string; num: number }) {
  return (
    <div className="kpi">
      <div className="lbl">{label}</div>
      <div className="num tnum">{num.toLocaleString()}</div>
    </div>
  );
}
