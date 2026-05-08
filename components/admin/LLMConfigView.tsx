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

export interface LLMConfigItem {
  id: string;
  name: string;
  provider: string;
  api_protocol: string;
  base_url: string | null;
  model: string;
  temperature: number;
  timeout_ms: number;
  retries: number;
  is_active: boolean;
  supports_vision: boolean;
  api_key_masked: string;
  updated_by: string;
  updated_at: string;
}

interface Props {
  items: LLMConfigItem[];
  configError: string | null;
}

const Ico = ({ d }: { d: string }) => (
  <svg className="icn" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: d }} />
);
const I = {
  add: <Ico d='<path d="M12 5v14M5 12h14"/>' />,
  refresh: <Ico d='<path d="M4 12a8 8 0 0 1 13.7-5.6L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15"/><path d="M4 20v-5h5"/>' />,
  edit: <Ico d='<path d="m14.7 6.3 3 3-9.4 9.4H5.3v-3z"/><path d="m12.5 8.5 3 3"/>' />,
  trash: <Ico d='<path d="M4 7h16"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M6 7v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7"/><path d="M10 11v6M14 11v6"/>' />,
  power: <Ico d='<path d="M12 4v8"/><path d="M7.5 7.5a7 7 0 1 0 9 0"/>' />,
};

interface TestResult { id: string; ok: boolean; latency_ms?: number; sample?: string; error?: string }

export function LLMConfigView({ items, configError }: Props) {
  const router = useRouter();
  const [showAdd, setShowAdd] = React.useState(false);
  const [editTarget, setEditTarget] = React.useState<LLMConfigItem | null>(null);
  const [testResult, setTestResult] = React.useState<TestResult | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [flash, setFlash] = React.useState<{ msg: string; kind: "ok" | "err" } | null>(null);

  React.useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 2400);
    return () => clearTimeout(t);
  }, [flash]);

  async function activate(c: LLMConfigItem): Promise<void> {
    if (c.is_active) return;
    setBusyId(c.id);
    try {
      const res = await fetch(`/api/admin/llm/${c.id}/activate`, { method: "POST" });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      setFlash({ msg: `已激活 ${c.name}`, kind: "ok" });
      router.refresh();
    } catch (e) {
      setFlash({ msg: e instanceof Error ? e.message : "激活失败", kind: "err" });
    } finally {
      setBusyId(null);
    }
  }

  async function deleteOne(c: LLMConfigItem): Promise<void> {
    if (c.is_active) {
      setFlash({ msg: "启用中的配置不能删除,请先启用其他配置", kind: "err" });
      return;
    }
    if (!confirm(`确定删除配置 "${c.name}"?`)) return;
    setBusyId(c.id);
    try {
      const res = await fetch(`/api/admin/llm/${c.id}`, { method: "DELETE" });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      setFlash({ msg: "已删除", kind: "ok" });
      router.refresh();
    } catch (e) {
      setFlash({ msg: e instanceof Error ? e.message : "删除失败", kind: "err" });
    } finally {
      setBusyId(null);
    }
  }

  async function testConn(c: LLMConfigItem): Promise<void> {
    setBusyId(c.id);
    setTestResult(null);
    try {
      const res = await fetch(`/api/admin/llm/${c.id}/test`, { method: "POST" });
      const j = (await res.json()) as TestResult;
      setTestResult({ ...j, id: c.id });
    } catch (e) {
      setTestResult({ id: c.id, ok: false, error: e instanceof Error ? e.message : "网络错误" });
    } finally {
      setBusyId(null);
    }
  }

  const activeCount = items.filter((i) => i.is_active).length;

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
            {I.add} 新增配置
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

      <div className="at-card table-wrap" style={{ marginBottom: 20, padding: 0, overflow: "hidden" }}>
        <table className="at-tbl tbl">
          <thead>
            <tr>
              <th style={{ width: "16%" }}>名称 · 服务商</th>
              <th style={{ width: "26%" }}>接入地址 / API 密钥</th>
              <th style={{ width: "16%" }}>模型</th>
              <th style={{ width: "12%" }}>参数</th>
              <th style={{ width: "10%" }}>状态</th>
              <th style={{ width: "20%", textAlign: "right" }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && (
              <tr>
                <td colSpan={6} style={{ textAlign: "center", color: "var(--ink-3)", padding: "32px 8px" }}>
                  还没有 AI 配置 — 点 [+ 新增配置] 添加。
                </td>
              </tr>
            )}
            {items.map((c) => (
              <tr key={c.id} className={c.is_active ? "selected" : ""}>
                <td>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: 16, fontWeight: 400, color: "var(--ink)" }}>{c.name}</div>
                  <div style={{ fontSize: 11, marginTop: 2, display: "flex", alignItems: "center", gap: 6 }}>
                    <span className="muted mono" style={{ fontFamily: "var(--font-mono)", color: "var(--ink-3)" }}>{c.provider}</span>
                    <span
                      className="at-tag at-tag-q"
                      style={{ fontSize: 10 }}
                      title={c.api_protocol === "anthropic" ? "Anthropic Messages API" : "OpenAI 兼容协议"}
                    >
                      {c.api_protocol === "anthropic" ? "Anthropic API" : "OpenAI API"}
                    </span>
                  </div>
                </td>
                <td>
                  <div className="mono" style={{ fontSize: 11, color: "var(--ink-3)", fontFamily: "var(--font-mono)" }}>
                    {c.base_url ?? "(用服务商默认地址)"}
                  </div>
                  <div className="api-key" style={{ marginTop: 3, fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-2)", letterSpacing: "0.08em" }}>
                    {c.api_key_masked}
                  </div>
                </td>
                <td>
                  <span className="mono" style={{ fontSize: 12, color: "var(--ink-2)", fontFamily: "var(--font-mono)" }}>{c.model}</span>
                  {c.supports_vision && (
                    <span
                      className="at-tag at-tag-q"
                      style={{ fontSize: 10, marginLeft: 4 }}
                      title="此模型支持图片输入 (vision)"
                    >
                      vision
                    </span>
                  )}
                </td>
                <td>
                  <span className="muted-2 mono" style={{ fontSize: 10.5, fontFamily: "var(--font-mono)", color: "var(--ink-3)" }}>
                    温度 {c.temperature} / 超时 {c.timeout_ms}ms / 重试 {c.retries}
                  </span>
                </td>
                <td>
                  {c.is_active ? (
                    <span className="active-tag"><span className="d" />启用中</span>
                  ) : (
                    <span className="inactive-tag">未启用</span>
                  )}
                </td>
                <td style={{ textAlign: "right" }}>
                  <div className="row-acts" style={{ justifyContent: "flex-end", opacity: 1 }}>
                    <button className="ic" type="button" title="测试连接" disabled={busyId === c.id} onClick={() => testConn(c)}>
                      {I.refresh}
                    </button>
                    {!c.is_active && (
                      <button className="ic" type="button" title="启用此配置" disabled={busyId === c.id} onClick={() => activate(c)}>
                        {I.power}
                      </button>
                    )}
                    <button className="ic" type="button" title="编辑" disabled={busyId === c.id} onClick={() => setEditTarget(c)}>
                      {I.edit}
                    </button>
                    <button
                      className="ic danger"
                      type="button"
                      title={c.is_active ? "启用中的配置不能删" : "删除"}
                      disabled={busyId === c.id || c.is_active}
                      onClick={() => deleteOne(c)}
                    >
                      {I.trash}
                    </button>
                  </div>
                  {testResult && testResult.id === c.id && (
                    <div style={{ marginTop: 6, fontSize: 11, textAlign: "right", fontFamily: "var(--font-mono)" }}>
                      {testResult.ok ? (
                        <span style={{ color: "var(--sage)" }}>
                          ✓ {testResult.latency_ms}ms · {testResult.sample}
                        </span>
                      ) : (
                        <span style={{ color: "var(--terra)" }}>✗ {testResult.error}</span>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="muted" style={{ fontSize: 11.5, lineHeight: 1.7 }}>
        · 路由策略:检测流程运行时使用启用中的配置;<b style={{ color: "var(--ink)" }}>同时只能有 1 条启用</b>。<br />
        · 新增时 API 密钥加密后存入数据库,界面永远不显示明文(只显示前 4 位 + 后 4 位)。<br />
        · "测试连接"直接调用服务商接口,不计入 AI 通话记录。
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
