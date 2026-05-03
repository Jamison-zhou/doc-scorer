"use client";

/**
 * LLMConfigView —— P-6 LLM 配置 (Client, Phase 3 placeholder)
 *
 * 当前 .env 配置只读展示。完整 LLMConfig 表 / 测试连接 / 新增 / 配额追踪
 * 在 plan Task 22-23 (P5) 实施。
 */

import * as React from "react";

export interface ProviderInfo {
  id: string;
  name: string;
  org: string;
  endpoint: string;
  model: string;
  keyMasked: string;
  active: boolean;
  role: string;
}

const Ico = ({ d, size = 14 }: { d: string; size?: number }) => (
  <svg
    className="icn"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    dangerouslySetInnerHTML={{ __html: d }}
  />
);
const I = {
  add: <Ico d='<path d="M12 5v14M5 12h14"/>' />,
  refresh: <Ico d='<path d="M4 12a8 8 0 0 1 13.7-5.6L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15"/><path d="M4 20v-5h5"/>' />,
  copy: <Ico d='<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>' />,
};

interface Props {
  providers: ProviderInfo[];
  defaultProvider: string;
  configError: string | null;
}

export function LLMConfigView({ providers, defaultProvider, configError }: Props) {
  const activeCount = providers.filter((p) => p.active).length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">LLM 配置</h1>
          <p className="page-sub">
            provider 路由 · API key · 配额与成本(只读 — 配置位于 .env.local,完整 CRUD 由 plan Task 22 实现)
          </p>
        </div>
        <div className="flex gap8">
          <button className="btn" type="button" disabled title="待 LLMConfig 表实现">
            {I.refresh} 全部测试连接
          </button>
          <button className="btn primary" type="button" disabled title="待 LLMConfig 表实现">
            {I.add} 新增 provider
          </button>
        </div>
      </div>

      {configError && (
        <div className="banner warn" style={{ marginBottom: 12 }}>
          <b>config 加载错误:</b> <span className="mono">{configError}</span>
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
          {providers.length} · {activeCount} active · 默认 {defaultProvider}
        </span>
      </div>

      <div className="table-wrap" style={{ marginBottom: 20 }}>
        <table className="tbl">
          <thead>
            <tr>
              <th style={{ width: "20%" }}>名称</th>
              <th style={{ width: "30%" }}>endpoint / api_key</th>
              <th style={{ width: "20%" }}>角色</th>
              <th style={{ width: "15%" }}>默认 model</th>
              <th style={{ width: "10%" }}>状态</th>
              <th style={{ width: "5%", textAlign: "right" }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {providers.map((p) => (
              <tr key={p.id}>
                <td>
                  <div style={{ fontWeight: 500, color: "var(--ink)" }}>{p.name}</div>
                  <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>{p.org}</div>
                </td>
                <td>
                  <div className="tnum" style={{ fontSize: 11.5, color: "var(--ink-2)" }}>
                    {p.endpoint}
                  </div>
                  <div className="api-key" style={{ marginTop: 3 }}>
                    {p.keyMasked}
                  </div>
                </td>
                <td>
                  <span className="muted" style={{ fontSize: 12 }}>{p.role}</span>
                </td>
                <td>
                  <span className="mono" style={{ fontSize: 11.5, color: "var(--ink-2)" }}>{p.model}</span>
                </td>
                <td>
                  {p.active ? (
                    <span className="active-tag">
                      <span className="d" />
                      active
                    </span>
                  ) : (
                    <span className="inactive-tag">— inactive</span>
                  )}
                </td>
                <td style={{ textAlign: "right" }}>
                  <div className="row-acts" style={{ justifyContent: "flex-end", opacity: 1 }}>
                    <button className="ic" type="button" disabled title="待实现">
                      {I.refresh}
                    </button>
                    <button className="ic" type="button" disabled title="待实现">
                      {I.copy}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div
        className="muted"
        style={{ fontSize: 11.5, marginBottom: 22, lineHeight: 1.7 }}
      >
        路由策略:默认走 <b style={{ color: "var(--ink)" }}>{defaultProvider}</b>{" "}
        的 default model;切换 provider 通过 .env.local 的 <span className="mono">LLM_PROVIDER</span>{" "}
        环境变量。配置变化需要重启 dev server。
      </div>

      {/* mock 团队配额 + 月度汇总 (placeholder) */}
      <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 16, alignItems: "flex-start" }}>
        <div>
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
            <span>团队配额</span>
            <span className="muted tnum" style={{ fontWeight: 400 }}>
              🚧 待 P5 实施 (LLMQuota schema + 团队归属字段)
            </span>
          </div>
          <div className="table-wrap" style={{ opacity: 0.55 }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>团队</th>
                  <th style={{ textAlign: "right", width: 80 }}>用户</th>
                  <th style={{ width: 220 }}>调用 / 配额</th>
                  <th style={{ textAlign: "right", width: 100 }}>成本</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={4} style={{ textAlign: "center", color: "var(--ink-3)", padding: "32px 8px" }}>
                    暂无团队 / 配额数据。User 表当前无 team 字段,需要 P5 schema 扩展。
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: "var(--ink)", margin: "4px 0 10px" }}>
            本月汇总
          </div>
          <div className="kpi-grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <Kpi label="总调用" value="—" sub="LLMCallTrace.count(月)" />
            <Kpi label="总成本" value="—" sub="待加 cost_per_token 字段" />
            <Kpi label="缓存命中" value="—" sub="待加 cached 字段" />
            <Kpi label="超时重试" value="—" sub="待加 retry_count 字段" />
          </div>

          <div
            style={{
              marginTop: 14,
              padding: 12,
              background: "var(--panel)",
              border: "1px solid var(--line)",
              borderRadius: "var(--r-md)",
              fontSize: 12,
              color: "var(--ink-2)",
              lineHeight: 1.65,
            }}
          >
            <div style={{ fontWeight: 600, color: "var(--ink)", marginBottom: 6 }}>本月异常</div>
            <span style={{ color: "var(--ink-3)" }}>
              🚧 异常事件流尚未持久化 — 需要新增 LLMIncident 表(or 复用 LLMCallTrace.error 字段聚合)。
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="kpi" style={{ padding: 14 }}>
      <div className="lbl">{label}</div>
      <div className="num tnum">{value}</div>
      <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>{sub}</div>
    </div>
  );
}
