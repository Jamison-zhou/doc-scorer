/**
 * /admin/settings — 系统设置 (P5 简版,只读)
 *
 * 当前阶段:展示 .env / 数据库当前生效的关键配置 + 操作指引。
 * 未来:可改为 SystemSetting 表 + admin 编辑(影响 hotpath 不需重启)。
 */

import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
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
  if (session.user.role !== "admin") redirect("/");

  const info = await loadInfo();

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">系统设置</h1>
          <p className="page-sub">
            当前生效配置(只读)。修改 env 后需重启服务才生效;LLMConfig 在
            <a href="/admin/llm" style={{ color: "var(--accent-strong)", marginLeft: 4 }}>LLM 配置</a> 页编辑后即时生效。
          </p>
        </div>
      </div>

      {/* Active LLM */}
      <div className="section-title">当前 active LLMConfig</div>
      {info.activeLlm ? (
        <div className="panel" style={{ padding: "14px 18px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "120px 1fr", gap: "8px 16px", fontSize: 12.5 }}>
            <span className="muted">name</span><b>{info.activeLlm.name}</b>
            <span className="muted">provider</span><span className="mono">{info.activeLlm.provider}</span>
            <span className="muted">model</span><span className="mono"><b>{info.activeLlm.model}</b></span>
            <span className="muted">base_url</span><span className="mono">{info.activeLlm.base_url ?? "(provider default)"}</span>
            <span className="muted">temperature</span><span className="mono">{info.activeLlm.temperature}</span>
            <span className="muted">timeout_ms</span><span className="mono">{info.activeLlm.timeout_ms}</span>
          </div>
        </div>
      ) : (
        <div className="banner warn">无 active LLMConfig。请到 /admin/llm 创建并激活,否则 detection 跑不通。</div>
      )}

      {/* env */}
      <div className="section-title" style={{ marginTop: 24 }}>环境变量(只读)</div>
      <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
        <table className="tbl">
          <thead>
            <tr><th style={{ width: "30%" }}>KEY</th><th>VALUE</th></tr>
          </thead>
          <tbody>
            {Object.entries(info.env).map(([k, v]) => (
              <tr key={k}>
                <td className="mono" style={{ fontSize: 11.5 }}>{k}</td>
                <td className="mono" style={{ fontSize: 11.5, color: v.includes("unset") || v.includes("default") ? "var(--ink-3)" : "var(--ink)" }}>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* DB 概览 */}
      <div className="section-title" style={{ marginTop: 24 }}>数据库概览</div>
      <div className="kpi-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
        <Kpi label="用户" num={info.userCount} />
        <Kpi label="检测 run" num={info.runCount} />
        <Kpi label="项目案例" num={info.caseCount} />
        <Kpi label="LLMConfig 配置" num={info.llmCfgCount} />
      </div>

      <div className="muted-2" style={{ fontSize: 11.5, marginTop: 16, lineHeight: 1.6 }}>
        💡 后续可演进:把 MAX_UPLOAD_BYTES / DEFAULT_DAILY_QUOTA 等用 SystemSetting 表持久化,
        admin 编辑后即时生效不需重启。当前 P5 阶段保持只读简版。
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
