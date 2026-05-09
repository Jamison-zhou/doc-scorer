"use client";

/**
 * BreakdownView —— B 级需求清单渲染 + 富文本复制 (P5)
 *
 * 跟 PM 实际工作流对齐:
 *   - 没生成 → 大按钮 [🪄 生成 B 级需求清单]
 *   - 已生成 → 渲染 + [📋 复制富文本到剪贴板] + [🔄 重新生成]
 *
 * 富文本复制:
 *   navigator.clipboard.write 同时塞 text/plain (markdown) + text/html (渲染版),
 *   粘到云效富文本编辑器自动保留格式(粗体/标题/列表/表格),跟从 DeepSeek 复制粘贴
 *   过来一个体验。
 */

import * as React from "react";
import type {
  RequirementsBreakdown,
  BreakdownItem,
} from "@/lib/domain/requirementsBreakdown";

interface Props {
  /**
   * 兼容旧调用 (cases 详情页): 走 POST /api/admin/cases/{caseId}/generate-breakdown
   * 不传则必须传 generateRequest (新模块 conversions 用法).
   */
  caseId?: string;
  /**
   * 自定义生成请求 — conversions 模块走 POST /api/admin/conversions { runId }.
   * 优先级高于 caseId. 返回的 JSON 必须含 breakdown 或 output 字段.
   */
  generateRequest?: {
    url: string;
    /** 默认 POST */
    method?: "POST" | "PUT";
    /** body (会 JSON.stringify) */
    body?: unknown;
  };
  initial: RequirementsBreakdown | null;
  generatedAt: string | null;
  generatedBy: string | null;
  /** 是否隐藏"重新生成"按钮 (只读模式) — 未来 director 角色用 */
  readOnly?: boolean;
}

export function BreakdownView({
  caseId,
  generateRequest,
  initial,
  generatedAt,
  generatedBy,
  readOnly,
}: Props) {
  const [breakdown, setBreakdown] = React.useState<RequirementsBreakdown | null>(initial);
  const [meta, setMeta] = React.useState({ at: generatedAt, by: generatedBy });
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  async function generate(): Promise<void> {
    if (!confirm(breakdown ? "重新生成?\n现有清单会被覆盖。" : "调用 AI 模型生成 B 级需求清单?\n大约 60-120 秒,会消耗 tokens(模型计费单位)。")) return;
    setBusy(true);
    setErr(null);
    try {
      // 双路由支持: generateRequest 优先, 否则回落到 caseId 模式
      let res: Response;
      if (generateRequest) {
        res = await fetch(generateRequest.url, {
          method: generateRequest.method ?? "POST",
          headers: { "Content-Type": "application/json" },
          body: generateRequest.body ? JSON.stringify(generateRequest.body) : undefined,
        });
      } else if (caseId) {
        res = await fetch(`/api/admin/cases/${caseId}/generate-breakdown`, { method: "POST" });
      } else {
        throw new Error("BreakdownView 缺少 generateRequest 或 caseId");
      }
      const j = (await res.json()) as {
        ok?: boolean;
        breakdown?: RequirementsBreakdown;
        output?: RequirementsBreakdown; // conversions 接口返回 output
        error?: string;
        message?: string;
      };
      const result = j.breakdown ?? j.output;
      if (!res.ok || !result) throw new Error(j.message ?? j.error ?? `HTTP ${res.status}`);
      setBreakdown(result);
      setMeta({ at: new Date().toISOString(), by: "刚刚生成" });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "生成失败");
    } finally {
      setBusy(false);
    }
  }

  async function copyRichText(): Promise<void> {
    if (!breakdown) return;
    const md = renderMarkdown(breakdown);
    const html = renderHtml(breakdown);
    try {
      // 优先 ClipboardItem 双格式 (Chrome/Edge),浏览器粘到云效富文本会用 HTML
      if (typeof window !== "undefined" && "ClipboardItem" in window) {
        const item = new ClipboardItem({
          "text/plain": new Blob([md], { type: "text/plain" }),
          "text/html": new Blob([html], { type: "text/html" }),
        });
        await navigator.clipboard.write([item]);
      } else {
        await navigator.clipboard.writeText(md);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (e) {
      setErr("复制失败:" + (e instanceof Error ? e.message : String(e)));
    }
  }

  if (!breakdown) {
    return (
      <section className="panel" style={{ padding: 20, textAlign: "center" }}>
        <h3 style={{ margin: "0 0 6px 0", fontSize: 14, fontWeight: 600 }}>📋 B 级需求清单</h3>
        <p className="muted" style={{ fontSize: 12, marginTop: 0, marginBottom: 14 }}>
          PM 拆给开发的"独立可交付需求 + 研发分工"清单,可一键复制富文本粘到云效。
        </p>
        {err && <div className="banner danger" style={{ marginBottom: 12 }}>{err}</div>}
        <button
          type="button"
          className="btn primary"
          onClick={generate}
          disabled={busy}
          style={{ minWidth: 200 }}
        >
          {busy ? "AI 生成中… 约 60-120 秒" : "🪄 生成 B 级需求清单"}
        </button>
      </section>
    );
  }

  return (
    <section className="panel" style={{ padding: 20 }}>
      <header style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 14 }}>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>📋 B 级需求清单</h3>
        <span className="muted-2" style={{ fontSize: 11 }}>
          {breakdown.breakdown.length} 条需求 · 基线 <code>{breakdown.baseline_version}</code>
          {meta.at && <> · 生成于 {meta.at.slice(0, 16).replace("T", " ")}</>}
          {meta.by && <> · {meta.by}</>}
        </span>
        <span style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <button type="button" className="btn primary" onClick={copyRichText}>
            {copied ? "✓ 已复制" : "📋 复制富文本(粘到云效)"}
          </button>
          {!readOnly && (
            <button type="button" className="btn" onClick={generate} disabled={busy}>
              {busy ? "重新生成中…" : "🔄 重新生成"}
            </button>
          )}
        </span>
      </header>

      {err && <div className="banner danger" style={{ marginBottom: 12 }}>{err}</div>}

      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {breakdown.breakdown.map((b) => (
          <BItem key={b.id} item={b} />
        ))}
      </div>
    </section>
  );
}

function BItem({ item }: { item: BreakdownItem }) {
  return (
    <article
      style={{
        borderLeft: "3px solid var(--accent-strong)",
        paddingLeft: 14,
        background: "var(--panel-2)",
        borderRadius: "0 var(--r-md) var(--r-md) 0",
        padding: "14px 16px 14px 14px",
      }}
    >
      <header style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 8 }}>
        <span className="mono" style={{ fontSize: 12, fontWeight: 600, color: "var(--accent-strong)" }}>
          {item.id}
        </span>
        <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: "var(--ink)" }}>
          {item.title}
        </h4>
        <span className="muted-2" style={{ fontSize: 11, marginLeft: "auto" }}>
          基线 {item.version}
        </span>
      </header>

      <Field label="背景">{item.background}</Field>
      <Field label="概述">{item.overview}</Field>
      <Field label="模拟场景">{item.scenarios}</Field>

      <Field label={`功能点 (${item.function_points.length})`}>
        <ul style={{ margin: "4px 0 0 0", paddingLeft: 18 }}>
          {item.function_points.map((fp, i) => (
            <li key={i} style={{ fontSize: 12.5, lineHeight: 1.6 }}>{fp}</li>
          ))}
        </ul>
      </Field>

      <Field label="优化建议">
        <div style={{ fontSize: 12.5, lineHeight: 1.6 }}>{item.optimization.suggestions}</div>
        <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>
          可行性:{item.optimization.feasibility}
        </div>
      </Field>

      {item.exception_scenarios && (
        <Field label="异常场景">
          <div style={{ fontSize: 12.5, lineHeight: 1.6, color: "var(--warn)" }}>
            ⚠ {item.exception_scenarios}
          </div>
        </Field>
      )}

      <Field label={`研发分工 (${item.dev_assignments.length})`}>
        <ul style={{ margin: "4px 0 0 0", paddingLeft: 18 }}>
          {item.dev_assignments.map((d, i) => (
            <li key={i} style={{ fontSize: 12.5, lineHeight: 1.6 }}>
              <b>{d.module}</b>:{d.task}
              <span className="mono" style={{ fontSize: 11, color: "var(--accent-strong)", marginLeft: 6 }}>
                {d.role_hint}
              </span>
            </li>
          ))}
        </ul>
      </Field>
    </article>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 8 }}>
      <div
        style={{
          fontSize: 10.5,
          fontWeight: 600,
          color: "var(--ink-3)",
          textTransform: "uppercase",
          letterSpacing: "0.04em",
          marginBottom: 2,
        }}
      >
        {label}
      </div>
      <div style={{ fontSize: 12.5, color: "var(--ink)", lineHeight: 1.6 }}>
        {children}
      </div>
    </div>
  );
}

/* ============ markdown / html 渲染 (用于剪贴板) ============ */

function renderMarkdown(b: RequirementsBreakdown): string {
  const lines: string[] = [];
  lines.push(`# ${b.project_name} 需求清单`);
  lines.push(`基线版本: ${b.baseline_version}`);
  lines.push("");
  for (const it of b.breakdown) {
    lines.push(`## ${it.id}: ${it.title}`);
    lines.push(`**版本号:** ${it.version}`);
    lines.push("");
    lines.push(`**需求背景:** ${it.background}`);
    lines.push("");
    lines.push(`**需求概述:** ${it.overview}`);
    lines.push("");
    lines.push("**功能详情:**");
    lines.push(`- 模拟场景: ${it.scenarios}`);
    lines.push(`- 功能点:`);
    for (const fp of it.function_points) lines.push(`  - ${fp}`);
    lines.push("");
    lines.push("**优化建议与评估:**");
    lines.push(`- 思考与建议: ${it.optimization.suggestions}`);
    lines.push(`- 可行性评估: ${it.optimization.feasibility}`);
    lines.push("");
    if (it.exception_scenarios) {
      lines.push(`**异常场景:** ${it.exception_scenarios}`);
      lines.push("");
    }
    lines.push("**研发分工建议:**");
    for (const d of it.dev_assignments) {
      lines.push(`- ${d.module}:${d.task} - ${d.role_hint}`);
    }
    lines.push("");
    lines.push("---");
    lines.push("");
  }
  return lines.join("\n");
}

function renderHtml(b: RequirementsBreakdown): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const parts: string[] = [];
  parts.push(`<h1>${esc(b.project_name)} 需求清单</h1>`);
  parts.push(`<p><b>基线版本:</b> ${esc(b.baseline_version)}</p>`);
  for (const it of b.breakdown) {
    parts.push(`<h2>${esc(it.id)}: ${esc(it.title)}</h2>`);
    parts.push(`<p><b>版本号:</b> ${esc(it.version)}</p>`);
    parts.push(`<p><b>需求背景:</b> ${esc(it.background)}</p>`);
    parts.push(`<p><b>需求概述:</b> ${esc(it.overview)}</p>`);
    parts.push(`<h3>功能详情</h3>`);
    parts.push(`<p><b>模拟场景:</b> ${esc(it.scenarios)}</p>`);
    parts.push(`<p><b>功能点:</b></p><ul>${it.function_points.map((fp) => `<li>${esc(fp)}</li>`).join("")}</ul>`);
    parts.push(`<h3>优化建议与评估</h3>`);
    parts.push(`<p><b>思考与建议:</b> ${esc(it.optimization.suggestions)}</p>`);
    parts.push(`<p><b>可行性评估:</b> ${esc(it.optimization.feasibility)}</p>`);
    if (it.exception_scenarios) {
      parts.push(`<p><b>异常场景:</b> ${esc(it.exception_scenarios)}</p>`);
    }
    parts.push(`<h3>研发分工建议</h3>`);
    parts.push(`<ul>${it.dev_assignments
      .map((d) => `<li><b>${esc(d.module)}:</b> ${esc(d.task)} <code>${esc(d.role_hint)}</code></li>`)
      .join("")}</ul>`);
    parts.push(`<hr/>`);
  }
  return parts.join("\n");
}
