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
 */

import * as React from "react";
import { useRouter } from "next/navigation";

export interface LLMConfigItem {
  id: string;
  name: string;
  provider: string;
  base_url: string | null;
  model: string;
  temperature: number;
  timeout_ms: number;
  retries: number;
  is_active: boolean;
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
  x: <Ico d='<path d="M6 6l12 12M6 18 18 6"/>' />,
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
      setFlash({ msg: "active 配置不能删,先激活别的", kind: "err" });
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
          <h1 className="page-title">LLM 配置</h1>
          <p className="page-sub">
            provider 路由 · API key · 配置管理(detector pipeline 运行时读 db.LLMConfig 的 active 配置)
          </p>
        </div>
        <div className="flex gap8">
          <button className="btn primary" type="button" onClick={() => setShowAdd(true)}>
            {I.add} 新增
          </button>
        </div>
      </div>

      {configError && (
        <div className="banner warn" style={{ marginBottom: 12 }}>
          <b>config 加载错误:</b> <span className="mono">{configError}</span>
        </div>
      )}

      {activeCount === 0 && (
        <div className="banner warn" style={{ marginBottom: 12 }}>
          <b>⚠️ 无 active LLMConfig:</b>detector pipeline 无法运行。请激活一条或新增。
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
        <span>Provider</span>
        <span className="muted tnum" style={{ fontWeight: 400 }}>
          {items.length} · {activeCount} active
        </span>
      </div>

      <div className="table-wrap" style={{ marginBottom: 20 }}>
        <table className="tbl">
          <thead>
            <tr>
              <th style={{ width: "16%" }}>名称 · provider</th>
              <th style={{ width: "26%" }}>endpoint / api_key</th>
              <th style={{ width: "16%" }}>model</th>
              <th style={{ width: "12%" }}>参数</th>
              <th style={{ width: "10%" }}>状态</th>
              <th style={{ width: "20%", textAlign: "right" }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && (
              <tr>
                <td colSpan={6} style={{ textAlign: "center", color: "var(--ink-3)", padding: "32px 8px" }}>
                  尚无 LLM 配置 — 点 [+ 新增] 添加。
                </td>
              </tr>
            )}
            {items.map((c) => (
              <tr key={c.id} className={c.is_active ? "selected" : ""}>
                <td>
                  <div style={{ fontWeight: 500, color: "var(--ink)" }}>{c.name}</div>
                  <div className="muted mono" style={{ fontSize: 11, marginTop: 2 }}>{c.provider}</div>
                </td>
                <td>
                  <div className="mono" style={{ fontSize: 11.5, color: "var(--ink-2)" }}>
                    {c.base_url ?? "(默认)"}
                  </div>
                  <div className="api-key" style={{ marginTop: 3 }}>
                    {c.api_key_masked}
                  </div>
                </td>
                <td>
                  <span className="mono" style={{ fontSize: 11.5, color: "var(--ink-2)" }}>{c.model}</span>
                </td>
                <td>
                  <span className="muted-2 mono" style={{ fontSize: 10.5 }}>
                    T={c.temperature} / {c.timeout_ms}ms / r={c.retries}
                  </span>
                </td>
                <td>
                  {c.is_active ? (
                    <span className="active-tag"><span className="d" />active</span>
                  ) : (
                    <span className="inactive-tag">— inactive</span>
                  )}
                </td>
                <td style={{ textAlign: "right" }}>
                  <div className="row-acts" style={{ justifyContent: "flex-end", opacity: 1 }}>
                    <button className="ic" type="button" title="测试连接" disabled={busyId === c.id} onClick={() => testConn(c)}>
                      {I.refresh}
                    </button>
                    {!c.is_active && (
                      <button className="ic" type="button" title="激活" disabled={busyId === c.id} onClick={() => activate(c)}>
                        {I.power}
                      </button>
                    )}
                    <button className="ic" type="button" title="编辑" disabled={busyId === c.id} onClick={() => setEditTarget(c)}>
                      {I.edit}
                    </button>
                    <button
                      className="ic danger"
                      type="button"
                      title={c.is_active ? "active 不能删" : "删除"}
                      disabled={busyId === c.id || c.is_active}
                      onClick={() => deleteOne(c)}
                    >
                      {I.trash}
                    </button>
                  </div>
                  {testResult && testResult.id === c.id && (
                    <div style={{ marginTop: 6, fontSize: 11, textAlign: "right" }}>
                      {testResult.ok ? (
                        <span style={{ color: "var(--ok)" }}>
                          ✓ {testResult.latency_ms}ms · {testResult.sample}
                        </span>
                      ) : (
                        <span style={{ color: "var(--high)" }}>✗ {testResult.error}</span>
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
        · 路由策略:detector pipeline 运行时读 active 配置;<b style={{ color: "var(--ink)" }}>同时只能 1 条 active</b>。<br />
        · `+ 新增` 时 api_key 加密后入库,UI 永远不显示明文(只 mask 前 4 + 后 4)。<br />
        · "测试连接" 直接调 provider /chat/completions,不计入 LLMCallTrace。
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
            background: flash.kind === "ok" ? "var(--ok)" : "var(--bad)",
            color: "oklch(1 0 0)",
            padding: "8px 14px",
            borderRadius: "var(--r-md)",
            fontSize: 12.5,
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

/* ============================================================
 * FormModal — 新增 / 编辑共用
 * ============================================================ */
function FormModal({
  mode,
  initial,
  onClose,
  onSaved,
}: {
  mode: "create" | "edit";
  initial?: LLMConfigItem;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = React.useState(initial?.name ?? "");
  const [provider, setProvider] = React.useState<"xiaomi" | "moonshot">(
    (initial?.provider as "xiaomi" | "moonshot") ?? "xiaomi",
  );
  const [baseUrl, setBaseUrl] = React.useState(initial?.base_url ?? "");
  const [apiKey, setApiKey] = React.useState("");
  const [model, setModel] = React.useState(initial?.model ?? "");
  const [temperature, setTemperature] = React.useState(initial?.temperature ?? 0);
  const [timeoutMs, setTimeoutMs] = React.useState(initial?.timeout_ms ?? 30_000);
  const [retries, setRetries] = React.useState(initial?.retries ?? 2);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  async function submit(): Promise<void> {
    setErr(null);
    if (!name.trim()) return setErr("name 必填");
    if (!model.trim()) return setErr("model 必填");
    if (mode === "create" && apiKey.length < 8) return setErr("api_key 至少 8 位");

    setBusy(true);
    try {
      const url = mode === "create" ? "/api/admin/llm" : `/api/admin/llm/${initial!.id}`;
      const method = mode === "create" ? "POST" : "PATCH";
      const body: Record<string, unknown> = {
        provider,
        base_url: baseUrl || undefined,
        model,
        temperature,
        timeout_ms: timeoutMs,
        retries,
      };
      if (mode === "create") {
        body.name = name;
        body.api_key = apiKey;
      } else {
        // edit:name 不可改;api_key 留空保留
        if (apiKey) body.api_key = apiKey;
      }
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      onSaved();
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "保存失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "oklch(0.20 0.02 260 / 0.32)",
        display: "grid",
        placeItems: "center",
        zIndex: 100,
        padding: "40px 20px",
      }}
    >
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: 520 }}>
        <div className="modal-head">
          <h3>{mode === "create" ? "新增 LLM 配置" : `编辑 · ${initial!.name}`}</h3>
          <button className="x" type="button" onClick={onClose}>{I.x}</button>
        </div>
        <div className="modal-body">
          {mode === "create" && (
            <div className="field">
              <label>name (唯一)</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="如 xiaomi-default" />
            </div>
          )}
          <div className="field-row">
            <div className="field">
              <label>provider</label>
              <select value={provider} onChange={(e) => setProvider(e.target.value as "xiaomi" | "moonshot")}>
                <option value="xiaomi">xiaomi</option>
                <option value="moonshot">moonshot</option>
              </select>
            </div>
            <div className="field">
              <label>model</label>
              <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="如 mimo-v2.5-pro" />
            </div>
          </div>
          <div className="field">
            <label>base_url (可选,默认 provider SDK 默认值)</label>
            <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.example.com/v1" />
          </div>
          <div className="field">
            <label>api_key {mode === "edit" && <span className="hint">(留空保留原值)</span>}</label>
            <input
              type="password"
              autoComplete="off"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={mode === "edit" ? "(保留原值)" : "sk-..."}
            />
          </div>
          <div className="field-row">
            <div className="field">
              <label>temperature</label>
              <input type="number" step={0.1} min={0} max={2} value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))} />
            </div>
            <div className="field">
              <label>timeout (ms)</label>
              <input type="number" step={1000} min={1000} max={120_000} value={timeoutMs}
                onChange={(e) => setTimeoutMs(Number(e.target.value))} />
            </div>
            <div className="field">
              <label>retries</label>
              <input type="number" min={0} max={5} value={retries}
                onChange={(e) => setRetries(Number(e.target.value))} />
            </div>
          </div>
          {err && <div className="banner warn" style={{ marginTop: 8 }}>{err}</div>}
        </div>
        <div className="modal-foot">
          <span className="hint muted-2">api_key 加密入库,响应永不返回明文</span>
          <span className="spacer" />
          <button className="btn ghost" type="button" onClick={onClose} disabled={busy}>取消</button>
          <button className="btn primary" type="button" disabled={busy} onClick={submit}>
            {busy ? "保存中…" : mode === "create" ? "创建" : "保存"}
          </button>
        </div>
      </div>
    </div>
  );
}
