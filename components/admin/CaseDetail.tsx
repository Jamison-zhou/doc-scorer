"use client";

/**
 * CaseDetail —— /admin/cases/[id] (P5 Phase A Task 6)
 *
 * 布局:
 *   header: title + client + industry + outcome chip + [编辑] + [删除]
 *   body:   左 60% 需求 / 右 40% 方案
 *   footer: 复盘表单 (outcome + note + [保存复盘])
 *
 * 交互:
 *   - 编辑 metadata → inline modal (CaseEditFields)
 *   - 删除 → confirm + DELETE → 跳列表
 *   - 复盘 → PATCH outcome / outcome_note
 *   - 补方案 → POST /api/admin/cases/[id]/attach-solution (textarea)
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BreakdownView } from "./BreakdownView";
import type { RequirementsBreakdown } from "@/lib/domain/requirementsBreakdown";

type Outcome = "draft" | "standard" | "custom" | "failed";

interface CaseData {
  id: string;
  title: string;
  client_name: string | null;
  industry_tag: string | null;
  outcome: Outcome;
  outcome_note: string | null;
  manual_requirement: string | null;
  source: "auto" | "manual";
  created_at: string;
  updated_at: string;
  requirement_run: {
    id: string;
    status: string;
    completed_at: string | null;
    high_count: number | null;
    mid_count: number | null;
    low_count: number | null;
    total_issues: number | null;
    project_name: string | null;
    file: { id: string; filename: string; uploaded_at: string } | null;
    user: { id: string; name: string; email: string | null } | null;
  } | null;
  solution: {
    id: string;
    title: string;
    body: string | null;
    source: string;
    created_at: string;
    file: { id: string; filename: string; uploaded_at: string } | null;
  } | null;
  reviewer: { id: string; name: string; email: string | null } | null;
  requirements_breakdown: RequirementsBreakdown | null;
  breakdown_generated_at: string | null;
  breakdown_generated_by: string | null;
}

const OUTCOME_LABEL: Record<Outcome, string> = {
  draft: "待复盘",
  standard: "用了标准模块",
  custom: "大量定制",
  failed: "失败 / 被否",
};
const OUTCOME_COLOR: Record<Outcome, string> = {
  draft: "var(--ink-3)",
  standard: "var(--ok)",
  custom: "var(--warn)",
  failed: "var(--high)",
};

export function CaseDetail({ data }: { data: CaseData }) {
  const router = useRouter();
  const [editOpen, setEditOpen] = React.useState(false);
  const [solutionDraft, setSolutionDraft] = React.useState("");
  const [solutionBusy, setSolutionBusy] = React.useState(false);
  const [solutionErr, setSolutionErr] = React.useState<string | null>(null);

  const [outcome, setOutcome] = React.useState<Outcome>(data.outcome);
  const [note, setNote] = React.useState(data.outcome_note ?? "");
  const [reviewBusy, setReviewBusy] = React.useState(false);
  const [reviewErr, setReviewErr] = React.useState<string | null>(null);
  const [reviewedAt, setReviewedAt] = React.useState<string | null>(null);

  const dirty = outcome !== data.outcome || (note ?? "") !== (data.outcome_note ?? "");

  async function saveReview() {
    setReviewBusy(true);
    setReviewErr(null);
    try {
      const res = await fetch(`/api/admin/cases/${data.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome, outcome_note: note || undefined }),
      });
      const j = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) throw new Error(j.message ?? j.error ?? `HTTP ${res.status}`);
      setReviewedAt(new Date().toISOString());
      router.refresh();
    } catch (e) {
      setReviewErr(e instanceof Error ? e.message : "保存失败");
    } finally {
      setReviewBusy(false);
    }
  }

  async function attachSolution() {
    if (!solutionDraft.trim()) {
      setSolutionErr("请填方案文本");
      return;
    }
    setSolutionBusy(true);
    setSolutionErr(null);
    try {
      const res = await fetch(`/api/admin/cases/${data.id}/attach-solution`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: solutionDraft.trim() }),
      });
      const j = (await res.json()) as { ok?: boolean; error?: string; message?: string };
      if (!res.ok) throw new Error(j.message ?? j.error ?? `HTTP ${res.status}`);
      setSolutionDraft("");
      router.refresh();
    } catch (e) {
      setSolutionErr(e instanceof Error ? e.message : "上传失败");
    } finally {
      setSolutionBusy(false);
    }
  }

  async function deleteCase() {
    if (!confirm("硬删除此案例?\n关联的 Solution / DetectionRun 不动,只删 case 行。")) return;
    const res = await fetch(`/api/admin/cases/${data.id}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/admin/cases");
    } else {
      alert("删除失败");
    }
  }

  return (
    <div className="page">
      {/* Header */}
      <div className="page-head" style={{ alignItems: "flex-start" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="page-title" style={{ wordBreak: "break-word" }}>
            {data.title}
          </h1>
          <div className="muted" style={{ fontSize: 12, marginTop: 4, display: "flex", gap: 12, flexWrap: "wrap" }}>
            <span>客户:{data.client_name || <span style={{ color: "var(--ink-4)" }}>—</span>}</span>
            <span>行业:{data.industry_tag || <span style={{ color: "var(--ink-4)" }}>—</span>}</span>
            <span>来源:<code style={{ fontSize: 11 }}>{data.source}</code></span>
            <span>创建:{data.created_at.slice(0, 10)}</span>
            {data.reviewer && <span>复盘者:{data.reviewer.name}</span>}
            <OutcomeChip outcome={data.outcome} />
          </div>
        </div>
        <div className="flex gap8">
          <button type="button" className="btn" onClick={() => setEditOpen(true)}>
            编辑
          </button>
          <button type="button" className="btn danger" onClick={deleteCase}>
            删除
          </button>
        </div>
      </div>

      <Link href="/admin/cases" className="muted" style={{ fontSize: 12, color: "var(--ink-3)", textDecoration: "none" }}>
        ← 返回案例库
      </Link>

      {/* Two-col body */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 6fr) minmax(0, 4fr)",
          gap: 16,
          marginTop: 16,
        }}
      >
        {/* 左:需求 */}
        <section className="panel" style={{ padding: 16 }}>
          <h3 style={{ margin: "0 0 12px 0", fontSize: 13, fontWeight: 600 }}>
            📋 需求
          </h3>
          {data.requirement_run ? (
            <RunSummary run={data.requirement_run} />
          ) : data.manual_requirement ? (
            <pre
              style={{
                margin: 0,
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                fontFamily: "var(--font-sans)",
                fontSize: 13,
                color: "var(--ink)",
                lineHeight: 1.6,
              }}
            >
              {data.manual_requirement}
            </pre>
          ) : (
            <div className="muted" style={{ fontSize: 12 }}>
              无需求数据(异常,应至少有 run 或 manual_requirement)
            </div>
          )}
        </section>

        {/* 右:方案 */}
        <section className="panel" style={{ padding: 16 }}>
          <h3 style={{ margin: "0 0 12px 0", fontSize: 13, fontWeight: 600 }}>
            📎 方案
          </h3>
          {data.solution ? (
            <SolutionView sol={data.solution} />
          ) : (
            <>
              <div className="muted" style={{ fontSize: 12, marginBottom: 10 }}>
                尚未挂方案。可在下方贴文本补传。
              </div>
              {solutionErr && (
                <div className="banner danger" style={{ marginBottom: 10 }}>
                  {solutionErr}
                </div>
              )}
              <textarea
                value={solutionDraft}
                onChange={(e) => setSolutionDraft(e.target.value)}
                placeholder="贴方案要点 / 全文…"
                rows={10}
                disabled={solutionBusy}
                style={{
                  width: "100%",
                  padding: 10,
                  border: "1px solid var(--line)",
                  borderRadius: "var(--r)",
                  background: "var(--panel)",
                  fontSize: 12.5,
                  fontFamily: "var(--font-sans)",
                  color: "var(--ink)",
                  outline: "none",
                  resize: "vertical",
                  boxSizing: "border-box",
                }}
              />
              <div style={{ marginTop: 10, textAlign: "right" }}>
                <button
                  type="button"
                  className="btn primary"
                  onClick={attachSolution}
                  disabled={solutionBusy}
                >
                  {solutionBusy ? "上传中…" : "保存方案"}
                </button>
              </div>
            </>
          )}
        </section>
      </div>

      {/* 复盘 */}
      <section className="panel" style={{ padding: 16, marginTop: 16 }}>
        <h3 style={{ margin: "0 0 12px 0", fontSize: 13, fontWeight: 600 }}>
          🪞 复盘
        </h3>
        {reviewErr && (
          <div className="banner danger" style={{ marginBottom: 10 }}>
            {reviewErr}
          </div>
        )}
        {reviewedAt && (
          <div className="banner info" style={{ marginBottom: 10 }}>
            已保存于 {new Date(reviewedAt).toLocaleString()}
          </div>
        )}

        <div className="field">
          <label>结论</label>
          <div className="chip-row" style={{ alignSelf: "flex-start" }}>
            {(["draft", "standard", "custom", "failed"] as Outcome[]).map((o) => (
              <button
                key={o}
                type="button"
                className={`chip ${outcome === o ? "on" : ""}`}
                onClick={() => setOutcome(o)}
                style={outcome === o ? { color: OUTCOME_COLOR[o], borderColor: OUTCOME_COLOR[o] } : undefined}
              >
                {OUTCOME_LABEL[o]}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label>复盘备注(可选)</label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="为什么定为此结论?有哪些可吸收成标准的点?"
            rows={5}
            style={{
              padding: 10,
              border: "1px solid var(--line)",
              borderRadius: "var(--r)",
              background: "var(--panel)",
              fontSize: 12.5,
              fontFamily: "var(--font-sans)",
              color: "var(--ink)",
              outline: "none",
              resize: "vertical",
            }}
          />
        </div>

        <div style={{ textAlign: "right" }}>
          <button
            type="button"
            className="btn primary"
            onClick={saveReview}
            disabled={!dirty || reviewBusy}
            title={!dirty ? "无改动" : ""}
          >
            {reviewBusy ? "保存中…" : "保存复盘"}
          </button>
        </div>
      </section>

      {/* P5: B 级需求清单 (PM 拆给开发用,可一键复制富文本到云效) */}
      <div style={{ marginTop: 16 }}>
        <BreakdownView
          caseId={data.id}
          initial={data.requirements_breakdown}
          generatedAt={data.breakdown_generated_at}
          generatedBy={data.breakdown_generated_by}
        />
      </div>

      {editOpen && (
        <CaseEditModal
          data={{
            title: data.title,
            client_name: data.client_name ?? "",
            industry_tag: data.industry_tag ?? "",
          }}
          onClose={() => setEditOpen(false)}
          caseId={data.id}
          onSaved={() => {
            setEditOpen(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function OutcomeChip({ outcome }: { outcome: Outcome }) {
  return (
    <span
      style={{
        display: "inline-block",
        padding: "2px 8px",
        fontSize: 11,
        fontWeight: 500,
        borderRadius: "var(--r)",
        color: OUTCOME_COLOR[outcome],
        border: `1px solid ${OUTCOME_COLOR[outcome]}`,
      }}
    >
      {OUTCOME_LABEL[outcome]}
    </span>
  );
}

function RunSummary({ run }: { run: NonNullable<CaseData["requirement_run"]> }) {
  return (
    <div>
      <div className="muted" style={{ fontSize: 11.5, marginBottom: 6 }}>
        来自检测 run <code className="mono" style={{ fontSize: 11 }}>{run.id.slice(0, 12)}</code> · 状态 {run.status}
        {run.completed_at && <> · 完成于 {run.completed_at.slice(0, 16).replace("T", " ")}</>}
      </div>
      {run.project_name && (
        <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 6 }}>
          {run.project_name}
        </div>
      )}
      {run.file && (
        <div className="muted-2" style={{ fontSize: 11.5, marginBottom: 8 }}>
          文件:{run.file.filename} · {run.file.uploaded_at.slice(0, 10)}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <SevPill label="高" n={run.high_count ?? 0} color="var(--high)" />
        <SevPill label="中" n={run.mid_count ?? 0} color="var(--warn)" />
        <SevPill label="低" n={run.low_count ?? 0} color="var(--ink-3)" />
        <SevPill label="共" n={run.total_issues ?? 0} color="var(--ink-2)" />
      </div>
      <Link
        href={`/detect/${run.id}`}
        style={{
          fontSize: 12,
          color: "var(--accent-strong)",
          textDecoration: "none",
        }}
      >
        → 查看完整检测报告
      </Link>
    </div>
  );
}

function SevPill({ label, n, color }: { label: string; n: number; color: string }) {
  return (
    <span
      style={{
        display: "inline-flex",
        gap: 4,
        alignItems: "baseline",
        padding: "3px 10px",
        fontSize: 11,
        borderRadius: "var(--r)",
        background: "var(--panel-2)",
        color: "var(--ink-3)",
      }}
    >
      {label}
      <b className="mono tnum" style={{ color, fontSize: 12 }}>{n}</b>
    </span>
  );
}

function SolutionView({ sol }: { sol: NonNullable<CaseData["solution"]> }) {
  return (
    <div>
      <div className="muted-2" style={{ fontSize: 11.5, marginBottom: 8 }}>
        {sol.source} · 创建 {sol.created_at.slice(0, 10)}
        {sol.file && <> · 文件 {sol.file.filename}</>}
      </div>
      {sol.body ? (
        <pre
          style={{
            margin: 0,
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
            fontFamily: "var(--font-sans)",
            fontSize: 12.5,
            color: "var(--ink)",
            lineHeight: 1.6,
            maxHeight: 400,
            overflowY: "auto",
          }}
        >
          {sol.body}
        </pre>
      ) : (
        <div className="muted" style={{ fontSize: 12 }}>
          (paired 方案,正文未抽,Phase B 加 docx 文本抽取)
        </div>
      )}
    </div>
  );
}

/* ============ 编辑 metadata 的小 modal ============ */

interface EditFields {
  title: string;
  client_name: string;
  industry_tag: string;
}

function CaseEditModal({
  data,
  caseId,
  onClose,
  onSaved,
}: {
  data: EditFields;
  caseId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = React.useState(data.title);
  const [client, setClient] = React.useState(data.client_name);
  const [industry, setIndustry] = React.useState(data.industry_tag);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [onClose, busy]);

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/admin/cases/${caseId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          client_name: client.trim(),
          industry_tag: industry.trim(),
        }),
      });
      const j = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) throw new Error(j.message ?? j.error ?? `HTTP ${res.status}`);
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "保存失败");
      setBusy(false);
    }
  }

  return (
    <div
      onClick={() => !busy && onClose()}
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
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: 460 }}>
        <div className="modal-head">
          <h3>编辑案例信息</h3>
          <button type="button" className="x" onClick={onClose} disabled={busy}>✕</button>
        </div>
        <div className="modal-body">
          {err && <div className="banner danger" style={{ marginBottom: 12 }}>{err}</div>}
          <div className="field">
            <label>标题 *</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} disabled={busy} />
          </div>
          <div className="field-row">
            <div className="field">
              <label>客户</label>
              <input value={client} onChange={(e) => setClient(e.target.value)} maxLength={120} disabled={busy} />
            </div>
            <div className="field">
              <label>行业</label>
              <input value={industry} onChange={(e) => setIndustry(e.target.value)} maxLength={60} disabled={busy} />
            </div>
          </div>
        </div>
        <div className="modal-foot">
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose} disabled={busy}>取消</button>
          <button type="button" className="btn primary" onClick={save} disabled={busy}>
            {busy ? "保存中…" : "保存"}
          </button>
        </div>
      </div>
    </div>
  );
}
