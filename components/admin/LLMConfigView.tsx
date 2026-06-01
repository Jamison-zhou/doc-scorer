"use client";

/**
 * LLMConfigView —— P-6 LLM 配置 真 db CRUD (P4 Phase 5)
 *
 * 操作:
 *   - 测试连接 → POST /api/admin/llm/[id]/test → flash latency + sample
 *   - 激活 → POST /api/admin/llm/[id]/activate → 事务,其他 inactive
 *   - 编辑 → modal (name 不可改) → PATCH
 *   - 删除 → confirm + DELETE (active 不让删)
 *   - + 新建 → modal → POST 201
 *
 * SWR mutate 用 router.refresh() 触发 SSR 重拉(整页刷新数据)。
 * FormModal + PROVIDER_PRESETS 拆到 LLMConfigForm.tsx。
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import { FormModal } from "./LLMConfigForm";
import { LLM_CONFIG_ICONS } from "./LLMConfigIcons";
import { LLMConfigTable } from "./LLMConfigTable";
import { countActiveConfigs } from "./llmConfigModel";
import type {
  LLMConfigFlash,
  LLMConfigItem,
  LLMConfigViewProps,
  LLMTestResult,
} from "./llmConfigTypes";

export type { LLMConfigItem } from "./llmConfigTypes";

export function LLMConfigView({ items, configError }: LLMConfigViewProps) {
  const router = useRouter();
  const [showAdd, setShowAdd] = React.useState(false);
  const [editTarget, setEditTarget] = React.useState<LLMConfigItem | null>(null);
  const [testResult, setTestResult] = React.useState<LLMTestResult | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [flash, setFlash] = React.useState<LLMConfigFlash | null>(null);

  React.useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 2400);
    return () => clearTimeout(timer);
  }, [flash]);

  async function activate(config: LLMConfigItem): Promise<void> {
    if (config.is_active) return;
    setBusyId(config.id);
    try {
      const res = await fetch(`/api/admin/llm/${config.id}/activate`, { method: "POST" });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(json.message ?? `HTTP ${res.status}`);
      }
      setFlash({ msg: `已激活 ${config.name}`, kind: "ok" });
      router.refresh();
    } catch (error) {
      setFlash({ msg: error instanceof Error ? error.message : "激活失败", kind: "err" });
    } finally {
      setBusyId(null);
    }
  }

  async function deleteOne(config: LLMConfigItem): Promise<void> {
    if (config.is_active) {
      setFlash({ msg: "启用中的配置不能删除,请先启用其他配置", kind: "err" });
      return;
    }
    if (!confirm(`确定删除配置 "${config.name}"?`)) return;
    setBusyId(config.id);
    try {
      const res = await fetch(`/api/admin/llm/${config.id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(json.message ?? `HTTP ${res.status}`);
      }
      setFlash({ msg: "已删除", kind: "ok" });
      router.refresh();
    } catch (error) {
      setFlash({ msg: error instanceof Error ? error.message : "删除失败", kind: "err" });
    } finally {
      setBusyId(null);
    }
  }

  async function testConn(config: LLMConfigItem): Promise<void> {
    setBusyId(config.id);
    setTestResult(null);
    try {
      const res = await fetch(`/api/admin/llm/${config.id}/test`, { method: "POST" });
      const json = (await res.json()) as LLMTestResult;
      setTestResult({ ...json, id: config.id });
    } catch (error) {
      setTestResult({ id: config.id, ok: false, error: error instanceof Error ? error.message : "网络错误" });
    } finally {
      setBusyId(null);
    }
  }

  const activeCount = countActiveConfigs(items);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>STUDIO · AI 配置</span>
          </div>
          <h1 className="page-title">AI 配置</h1>
          <p className="page-sub">
            服务商路由 · API 密钥 · 配置管理(检测流程运行时会读取启用中的 AI 配置)
          </p>
        </div>
        <div className="flex gap8">
          <button className="btn primary at-btn at-btn-solid" type="button" onClick={() => setShowAdd(true)}>
            {LLM_CONFIG_ICONS.add} 新增配置
          </button>
        </div>
      </div>

      {configError && (
        <div className="banner warn" style={{ marginBottom: 12, background: "var(--terra-soft)", border: "1px solid oklch(0.85 0.08 35)", borderRadius: "var(--r-md)", padding: "10px 16px", display: "flex", gap: 10 }}>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, letterSpacing: "0.14em", color: "var(--terra)", fontWeight: 700, whiteSpace: "nowrap" }}>配置加载错误</span>
          <span className="mono" style={{ fontSize: 12, color: "var(--terra)" }}>{configError}</span>
        </div>
      )}

      {activeCount === 0 && (
        <div className="banner warn" style={{ marginBottom: 12, background: "var(--terra-soft)", border: "1px solid oklch(0.85 0.08 35)", borderRadius: "var(--r-md)", padding: "10px 16px" }}>
          <b style={{ color: "var(--terra)" }}>没有启用中的 AI 配置:</b>
          <span style={{ fontSize: 13 }}> 检测流程无法运行。请启用一条或新增一条配置。</span>
        </div>
      )}

      <div
        style={{
          fontSize: 12,
          fontWeight: 600,
          color: "var(--ink)",
          margin: "4px 0 10px",
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <span className="at-eyebrow" style={{ fontSize: 11 }}>服务商配置</span>
        <span className="muted tnum" style={{ fontWeight: 400, fontSize: 12 }}>
          共 {items.length} 条 · {activeCount} 启用中
        </span>
      </div>

      <LLMConfigTable
        items={items}
        busyId={busyId}
        testResult={testResult}
        onTest={testConn}
        onActivate={activate}
        onEdit={setEditTarget}
        onDelete={deleteOne}
      />

      <div className="muted" style={{ fontSize: 11.5, lineHeight: 1.7 }}>
        · 路由策略:检测流程运行时使用启用中的配置;<b style={{ color: "var(--ink)" }}>同时只能有 1 条启用</b>。<br />
        · 新增时 API 密钥加密后存入数据库,界面永远不显示明文(只显示前 4 位 + 后 4 位)。<br />
        · &quot;测试连接&quot;直接调用服务商接口,不计入 AI 通话记录。
      </div>

      {showAdd && <FormModal mode="create" onClose={() => setShowAdd(false)} onSaved={() => router.refresh()} />}
      {editTarget && (
        <FormModal
          mode="edit"
          initial={editTarget}
          onClose={() => setEditTarget(null)}
          onSaved={() => router.refresh()}
        />
      )}

      {flash && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            left: "50%",
            transform: "translateX(-50%)",
            background: flash.kind === "ok" ? "var(--sage)" : "var(--terra)",
            color: "oklch(1 0 0)",
            padding: "10px 20px",
            borderRadius: "999px",
            fontSize: 12.5,
            fontFamily: "var(--font-sans)",
            zIndex: 200,
            boxShadow: "var(--shadow-pop)",
          }}
        >
          {flash.msg}
        </div>
      )}
    </div>
  );
}
