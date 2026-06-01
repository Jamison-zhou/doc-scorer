/**
 * /admin/settings — 系统设置 (P5 简版,只读)
 *
 * 当前阶段:展示 .env / 数据库当前生效的关键配置 + 操作指引。
 * 未来:可改为 SystemSetting 表 + admin 编辑(影响 hotpath 不需重启)。
 */

import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { auth } from "@/lib/platform/auth";
import { hasPermission } from "@/lib/platform/permissions";
import { ActiveLlmCard } from "./ActiveLlmCard";
import { SettingsEnvTable } from "./SettingsEnvTable";
import { SettingsKpiStrip } from "./SettingsKpiStrip";
import { loadSettingsInfo } from "./settingsData";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (!hasPermission(session, "module:settings")) redirect("/");

  const info = await loadSettingsInfo();

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>STUDIO · 系统设置</span>
          </div>
          <h1 className="page-title at-h2" style={{ fontFamily: "var(--font-display)", marginTop: 4 }}>
            系统设置
          </h1>
          <p
            className="page-sub"
            style={{ color: "var(--ink-3)", fontFamily: "var(--font-mono)", fontSize: 11.5 }}
          >
            当前生效的配置(只读) · AI 配置在{" "}
            <a href="/admin/llm" style={{ color: "var(--terra)" }}>
              AI 配置
            </a>{" "}
            页编辑后即时生效
          </p>
        </div>
      </div>

      <SettingsKpiStrip info={info} />
      <ActiveLlmCard activeLlm={info.activeLlm} />
      <SettingsEnvTable env={info.env} />

      <div style={{ fontSize: 11.5, color: "var(--ink-3)", lineHeight: 1.6, fontFamily: "var(--font-mono)" }}>
        · 后续优化方向:把上传大小上限、默认每日配额等参数挪到数据库持久化,管理员编辑后即时生效,不需要重启服务。当前阶段先保持只读简版。
      </div>
    </div>
  );
}
