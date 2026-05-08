"use client";

/**
 * LLMConfigForm —— 新增 / 编辑 AI 配置的 Modal 表单 (从 LLMConfigView 拆出)
 *
 * 包含:
 *   - ProviderPreset interface + PROVIDER_PRESETS 常量
 *   - FormModal 组件
 */

import * as React from "react";
import type { LLMConfigItem } from "./LLMConfigView";
import { useModalShortcuts } from "@/components/ui/useModalShortcuts";

// ============================================================
// 服务商预设
// ============================================================

export interface ProviderPreset {
  id: string;
  label: string;
  protocol: "openai" | "anthropic";
  baseUrl: string;
  modelHint: string;
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  { id: "openai", label: "OpenAI", protocol: "openai", baseUrl: "https://api.openai.com/v1", modelHint: "gpt-4o / gpt-4o-mini" },
  { id: "anthropic", label: "Anthropic", protocol: "anthropic", baseUrl: "https://api.anthropic.com", modelHint: "claude-opus-4-7 / claude-sonnet-4-6" },
  { id: "azure", label: "Azure OpenAI", protocol: "openai", baseUrl: "", modelHint: "(填部署名,base_url 必填)" },
  { id: "deepseek", label: "深度求索 DeepSeek", protocol: "openai", baseUrl: "https://api.deepseek.com/v1", modelHint: "deepseek-chat / deepseek-reasoner" },
  { id: "qwen", label: "阿里通义 Qwen", protocol: "openai", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", modelHint: "qwen-max / qwen-plus" },
  { id: "zhipu", label: "智谱 GLM", protocol: "openai", baseUrl: "https://open.bigmodel.cn/api/paas/v4", modelHint: "glm-4 / glm-4-flash" },
  { id: "moonshot", label: "月之暗面 Moonshot", protocol: "openai", baseUrl: "https://api.moonshot.cn/v1", modelHint: "moonshot-v1-32k" },
  { id: "xiaomi", label: "小米 MiMo", protocol: "openai", baseUrl: "", modelHint: "mimo-v2.5-pro" },
  { id: "doubao", label: "字节豆包 Doubao", protocol: "openai", baseUrl: "https://ark.cn-beijing.volces.com/api/v3", modelHint: "doubao-pro-32k" },
  { id: "custom", label: "自定义 (手填)", protocol: "openai", baseUrl: "", modelHint: "" },
];

// ============================================================
// 关闭按钮图标 (局部用)
// ============================================================

const Ico = ({ d }: { d: string }) => (
  <svg className="icn" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: d }} />
);
const IcoX = <Ico d='<path d="M6 6l12 12M6 18 18 6"/>' />;

// ============================================================
// FormModal
// ============================================================

export interface FormModalProps {
  mode: "create" | "edit";
  initial?: LLMConfigItem;
  onClose: () => void;
  onSaved: () => void;
}

export function FormModal({ mode, initial, onClose, onSaved }: FormModalProps) {
  // initialPresetId: 如果 initial.provider 命中预设就回显,否则 "custom"
  const initialPresetId = React.useMemo(() => {
    if (!initial) return "openai";
    const hit = PROVIDER_PRESETS.find((p) => p.id === initial.provider);
    return hit ? hit.id : "custom";
  }, [initial]);

  const [name, setName] = React.useState(initial?.name ?? "");
  const [presetId, setPresetId] = React.useState<string>(initialPresetId);
  // 当选 "custom" 时,provider 可手填;否则 = presetId
  const [customProvider, setCustomProvider] = React.useState<string>(
    initial && !PROVIDER_PRESETS.find((p) => p.id === initial.provider) ? initial.provider : "",
  );
  const [apiProtocol, setApiProtocol] = React.useState<"openai" | "anthropic">(
    (initial?.api_protocol as "openai" | "anthropic") ?? "openai",
  );
  const [baseUrl, setBaseUrl] = React.useState(initial?.base_url ?? "");
  const [apiKey, setApiKey] = React.useState("");
  const [model, setModel] = React.useState(initial?.model ?? "");
  const [temperature, setTemperature] = React.useState(initial?.temperature ?? 0);
  const [timeoutMs, setTimeoutMs] = React.useState(initial?.timeout_ms ?? 30_000);
  const [retries, setRetries] = React.useState(initial?.retries ?? 2);
  const [supportsVision, setSupportsVision] = React.useState(initial?.supports_vision ?? false);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const containerRef = useModalShortcuts<HTMLDivElement>({ open: true, onClose });

  // 选预设时自动填 base_url + 协议 (新建场景才覆盖,编辑场景不主动覆盖避免覆盖用户原值)
  function applyPreset(id: string): void {
    setPresetId(id);
    const preset = PROVIDER_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    if (id === "custom") {
      // 切到 custom: 保留 customProvider 让用户编辑
      return;
    }
    // 切到非 custom 预设: 清空 customProvider, 避免编辑模式残留旧值导致 UI 困惑
    setCustomProvider("");
    setApiProtocol(preset.protocol);
    if (mode === "create" || !baseUrl) {
      setBaseUrl(preset.baseUrl);
    }
  }

  const effectiveProvider = presetId === "custom" ? customProvider.trim() : presetId;
  const presetHint = PROVIDER_PRESETS.find((p) => p.id === presetId)?.modelHint ?? "";

  async function submit(): Promise<void> {
    setErr(null);
    if (!name.trim()) return setErr("配置名称必填");
    if (!effectiveProvider) return setErr("服务商必填(选预设或填自定义名称)");
    if (!model.trim()) return setErr("模型必填");
    if (mode === "create" && apiKey.length < 8) return setErr("API 密钥至少 8 位");

    setBusy(true);
    try {
      const url = mode === "create" ? "/api/admin/llm" : `/api/admin/llm/${initial!.id}`;
      const method = mode === "create" ? "POST" : "PATCH";
      const body: Record<string, unknown> = {
        provider: effectiveProvider,
        api_protocol: apiProtocol,
        base_url: baseUrl || undefined,
        model: model.trim(),
        temperature,
        timeout_ms: timeoutMs,
        retries,
        supports_vision: supportsVision,
      };
      if (mode === "create") {
        body.name = name.trim();
        body.api_key = apiKey;
      } else {
        // edit:name 改了才传 (避免触发自身重复检查); api_key 留空保留
        if (name.trim() !== initial!.name) body.name = name.trim();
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
      <div ref={containerRef} className="modal at-card" onClick={(e) => e.stopPropagation()} style={{ width: 560 }}>
        <div className="modal-head">
          <h3>{mode === "create" ? "新增 AI 配置" : `编辑 · ${initial!.name}`}</h3>
          <button className="x" type="button" onClick={onClose}>{IcoX}</button>
        </div>
        <div className="modal-body">
          <div className="field">
            <label>配置名称 <span className="hint muted-2">(不能与其他配置重复)</span></label>
            <input className="at-input" style={{ width: "100%", boxSizing: "border-box" }} value={name} onChange={(e) => setName(e.target.value)} placeholder="如 OpenAI 主力配置" />
          </div>
          <div className="field-row">
            <div className="field">
              <label>服务商</label>
              <select value={presetId} onChange={(e) => applyPreset(e.target.value)}>
                {PROVIDER_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>接入方式 (API 协议)</label>
              <select value={apiProtocol} onChange={(e) => setApiProtocol(e.target.value as "openai" | "anthropic")}>
                <option value="openai">OpenAI 兼容协议 (chat/completions)</option>
                <option value="anthropic">Anthropic Messages API</option>
              </select>
            </div>
          </div>
          {presetId === "custom" && (
            <div className="field">
              <label>自定义服务商 ID (英文,不超过 40 字)</label>
              <input
                className="at-input"
                style={{ width: "100%", boxSizing: "border-box" }}
                value={customProvider}
                onChange={(e) => setCustomProvider(e.target.value)}
                placeholder="如 my-internal-llm"
              />
            </div>
          )}
          <div className="field">
            <label>模型 {presetHint && <span className="hint muted-2" style={{ marginLeft: 4 }}>例: {presetHint}</span>}</label>
            <input
              className="at-input"
              style={{ width: "100%", boxSizing: "border-box" }}
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder={presetHint || "填模型 ID"}
            />
            <div className="hint muted-2" style={{ fontSize: 11, marginTop: 4 }}>
              同一服务商下模型名不能重复 (例: OpenAI 下不能有两条 gpt-4o)
            </div>
          </div>
          <div className="field">
            <label>接入地址 base_url <span className="hint muted-2">(选预设会自动填,可改)</span></label>
            <input
              className="at-input"
              style={{ width: "100%", boxSizing: "border-box" }}
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://api.example.com/v1"
            />
          </div>
          <div className="field">
            <label>API 密钥 {mode === "edit" && <span className="hint">(留空保留原值)</span>}</label>
            <input
              className="at-input"
              style={{ width: "100%", boxSizing: "border-box" }}
              type="password"
              autoComplete="off"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={mode === "edit" ? "(留空保留原值)" : "sk-... / sk-ant-..."}
            />
          </div>
          <div className="field-row">
            <div className="field">
              <label>采样温度</label>
              <input type="number" step={0.1} min={0} max={2} value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))} />
            </div>
            <div className="field">
              <label>超时(毫秒)</label>
              <input type="number" step={1000} min={1000} max={120_000} value={timeoutMs}
                onChange={(e) => setTimeoutMs(Number(e.target.value))} />
            </div>
            <div className="field">
              <label>重试次数</label>
              <input type="number" min={0} max={5} value={retries}
                onChange={(e) => setRetries(Number(e.target.value))} />
            </div>
          </div>
          <div className="field">
            <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", userSelect: "none" }}>
              <input
                type="checkbox"
                checked={supportsVision}
                onChange={(e) => setSupportsVision(e.target.checked)}
                style={{ width: 16, height: 16, cursor: "pointer" }}
              />
              <span>支持图片输入 (vision / multimodal)</span>
            </label>
            <div className="hint muted-2" style={{ fontSize: 11, marginTop: 4, paddingLeft: 26 }}>
              勾选后 AI 综合审稿会把文档里的嵌入图片发给模型。仅限支持 vision 的模型 (如 GPT-4o、Claude 3+ 系列)。小米 MiMo、早期 Moonshot 等不支持，勾选会导致 404 报错。
            </div>
          </div>
          {err && <div className="banner warn" style={{ marginTop: 8 }}>{err}</div>}
        </div>
        <div className="modal-foot">
          <span className="hint muted-2">API 密钥加密存入数据库,接口响应永远不返回明文</span>
          <span className="spacer" />
          <button className="btn ghost at-btn" type="button" onClick={onClose} disabled={busy}>取消</button>
          <button className="btn primary at-btn at-btn-solid" type="button" disabled={busy} onClick={submit}>
            {busy ? "保存中…" : mode === "create" ? "创建" : "保存"}
          </button>
        </div>
      </div>
    </div>
  );
}
