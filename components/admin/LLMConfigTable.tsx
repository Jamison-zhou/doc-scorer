import {
  canActivateConfig,
  canDeleteConfig,
  formatParameterSummary,
  formatTestResultSummary,
  getApiProtocolMeta,
} from "./llmConfigModel";
import type { LLMConfigItem, LLMTestResult } from "./llmConfigTypes";
import { LLM_CONFIG_ICONS } from "./LLMConfigIcons";

interface LLMConfigTableProps {
  items: LLMConfigItem[];
  busyId: string | null;
  testResult: LLMTestResult | null;
  onTest: (config: LLMConfigItem) => void;
  onActivate: (config: LLMConfigItem) => void;
  onEdit: (config: LLMConfigItem) => void;
  onDelete: (config: LLMConfigItem) => void;
}

export function LLMConfigTable({
  items,
  busyId,
  testResult,
  onTest,
  onActivate,
  onEdit,
  onDelete,
}: LLMConfigTableProps) {
  return (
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
          {items.map((config) => (
            <LLMConfigRow
              key={config.id}
              config={config}
              busyId={busyId}
              testResult={testResult}
              onTest={onTest}
              onActivate={onActivate}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LLMConfigRow({
  config,
  busyId,
  testResult,
  onTest,
  onActivate,
  onEdit,
  onDelete,
}: {
  config: LLMConfigItem;
  busyId: string | null;
  testResult: LLMTestResult | null;
  onTest: (config: LLMConfigItem) => void;
  onActivate: (config: LLMConfigItem) => void;
  onEdit: (config: LLMConfigItem) => void;
  onDelete: (config: LLMConfigItem) => void;
}) {
  const protocolMeta = getApiProtocolMeta(config.api_protocol);
  const resultSummary = testResult && testResult.id === config.id
    ? formatTestResultSummary(testResult)
    : null;

  return (
    <tr className={config.is_active ? "selected" : ""}>
      <td>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 16, fontWeight: 400, color: "var(--ink)" }}>{config.name}</div>
        <div style={{ fontSize: 11, marginTop: 2, display: "flex", alignItems: "center", gap: 6 }}>
          <span className="muted mono" style={{ fontFamily: "var(--font-mono)", color: "var(--ink-3)" }}>{config.provider}</span>
          <span className="at-tag at-tag-q" style={{ fontSize: 10 }} title={protocolMeta.title}>
            {protocolMeta.label}
          </span>
        </div>
      </td>
      <td>
        <div className="mono" style={{ fontSize: 11, color: "var(--ink-3)", fontFamily: "var(--font-mono)" }}>
          {config.base_url ?? "(用服务商默认地址)"}
        </div>
        <div className="api-key" style={{ marginTop: 3, fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-2)", letterSpacing: "0.08em" }}>
          {config.api_key_masked}
        </div>
      </td>
      <td>
        <span className="mono" style={{ fontSize: 12, color: "var(--ink-2)", fontFamily: "var(--font-mono)" }}>{config.model}</span>
        {config.supports_vision && (
          <span className="at-tag at-tag-q" style={{ fontSize: 10, marginLeft: 4 }} title="此模型支持图片输入 (vision)">
            vision
          </span>
        )}
      </td>
      <td>
        <span className="muted-2 mono" style={{ fontSize: 10.5, fontFamily: "var(--font-mono)", color: "var(--ink-3)" }}>
          {formatParameterSummary(config)}
        </span>
      </td>
      <td>
        {config.is_active ? (
          <span className="active-tag"><span className="d" />启用中</span>
        ) : (
          <span className="inactive-tag">未启用</span>
        )}
      </td>
      <td style={{ textAlign: "right" }}>
        <div className="row-acts" style={{ justifyContent: "flex-end", opacity: 1 }}>
          <button className="ic" type="button" title="测试连接" disabled={busyId === config.id} onClick={() => onTest(config)}>
            {LLM_CONFIG_ICONS.refresh}
          </button>
          {!config.is_active && (
            <button className="ic" type="button" title="启用此配置" disabled={!canActivateConfig(config, busyId)} onClick={() => onActivate(config)}>
              {LLM_CONFIG_ICONS.power}
            </button>
          )}
          <button className="ic" type="button" title="编辑" disabled={busyId === config.id} onClick={() => onEdit(config)}>
            {LLM_CONFIG_ICONS.edit}
          </button>
          <button
            className="ic danger"
            type="button"
            title={config.is_active ? "启用中的配置不能删" : "删除"}
            disabled={!canDeleteConfig(config, busyId)}
            onClick={() => onDelete(config)}
          >
            {LLM_CONFIG_ICONS.trash}
          </button>
        </div>
        {resultSummary && (
          <div style={{ marginTop: 6, fontSize: 11, textAlign: "right", fontFamily: "var(--font-mono)" }}>
            <span style={{ color: resultSummary.ok ? "var(--sage)" : "var(--terra)" }}>
              {resultSummary.text}
            </span>
          </div>
        )}
      </td>
    </tr>
  );
}
