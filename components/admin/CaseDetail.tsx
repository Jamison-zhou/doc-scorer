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
import { ModulePicker } from "./ModulePicker";
import type { CaseData, Outcome } from "./cases/caseDetailTypes";
import {
  isReviewDirty,
  OUTCOME_COLOR,
  OUTCOME_LABEL,
  OUTCOMES,
  relativeTime,
} from "./cases/caseDetailModel";
import { ArchivedCaseBanner, OutcomeChip, OwnerPicker, RunSummary, SolutionView } from "./cases/CaseDetailReadOnlyViews";
import { CaseEditModal } from "./cases/CaseEditModal";

export function CaseDetail({ data }: { data: CaseData }) {
  const router = useRouter();
  const [editOpen, setEditOpen] = React.useState(false);
  const [solutionDraft, setSolutionDraft] = React.useState("");
  const [solutionBusy, setSolutionBusy] = React.useState(false);
  const [solutionErr, setSolutionErr] = React.useState<string | null>(null);

  const [outcome, setOutcome] = React.useState<Outcome>(data.outcome);
  const [note, setNote] = React.useState(data.outcome_note ?? "");
  const [moduleId, setModuleId] = React.useState<string | null>(
    data.standard_module?.id ?? null,
  );
  const [reviewBusy, setReviewBusy] = React.useState(false);
  const [reviewErr, setReviewErr] = React.useState<string | null>(null);
  const [reviewedAt, setReviewedAt] = React.useState<string | null>(null);

  // owner
  const [ownerPickerOpen, setOwnerPickerOpen] = React.useState(false);
  const [ownerBusy, setOwnerBusy] = React.useState(false);

  async function setOwner(userId: string | null) {
    setOwnerBusy(true);
    try {
      await fetch(`/api/admin/cases/${data.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner_id: userId }),
      });
      router.refresh();
    } finally {
      setOwnerBusy(false);
      setOwnerPickerOpen(false);
    }
  }

  async function restoreCase() {
    await fetch(`/api/admin/cases/${data.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ archived_at: null }),
    });
    router.refresh();
  }

  const dirty = isReviewDirty(data, { outcome, note, moduleId });

  async function saveReview() {
    setReviewBusy(true);
    setReviewErr(null);
    try {
      const res = await fetch(`/api/admin/cases/${data.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outcome,
          outcome_note: note || undefined,
          standard_module_id: moduleId,
        }),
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
      setSolutionErr("请填写方案内容");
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
    if (!confirm("彻底删除该案例?\n关联的方案和检测记录不动,只删除案例本身。一旦删除无法恢复。")) return;
    const res = await fetch(`/api/admin/cases/${data.id}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/admin/cases");
    } else {
      alert("删除失败");
    }
  }

  return (
    <div className="page">
      {/* 归档 banner */}
      <ArchivedCaseBanner archivedAt={data.archived_at} onRestore={restoreCase} />

      {/* Header */}
      <div className="page-head" style={{ alignItems: "flex-start" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="page-title" style={{ wordBreak: "break-word" }}>
            {data.title}
          </h1>
          <div className="muted" style={{ fontSize: 12, marginTop: 4, display: "flex", gap: 12, flexWrap: "wrap" }}>
            <span>客户:{data.client_name || <span style={{ color: "var(--ink-4)" }}>—</span>}</span>
            <span>来源:{data.source === "auto" ? "自动归档" : "手动新建"}</span>
            <span>创建时间:{data.created_at.slice(0, 10)}</span>
            {data.reviewer && <span>复盘人:{data.reviewer.name}</span>}
            {/* 负责人 */}
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              负责人:
              <button
                type="button"
                disabled={ownerBusy}
                onClick={() => setOwnerPickerOpen((o) => !o)}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  color: "var(--accent-strong)",
                  fontSize: 12,
                  textDecoration: "underline",
                  textUnderlineOffset: 2,
                }}
              >
                {data.owner?.name ?? "—（点击指派）"}
              </button>
            </span>
            {/* 最后访问 */}
            {data.last_accessed_at && (
              <span>最后访问：{relativeTime(data.last_accessed_at)}</span>
            )}
            <OutcomeChip outcome={data.outcome} />
          </div>
          {/* owner picker 下拉 */}
          <OwnerPicker
            owner={data.owner}
            ownerCandidates={data.ownerCandidates}
            open={ownerPickerOpen}
            onSelect={setOwner}
          />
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
        ← 返回项目案例库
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
          {data.requirement_theme && (
            <div className="mono" style={{ fontSize: 11, color: "var(--ink-3)", marginBottom: 10 }}>
              {data.requirement_theme}
            </div>
          )}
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
              缺少需求数据(异常,应至少有一条检测记录或手填需求文本)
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
                还没挂方案。可在下方贴文本补传。
              </div>
              {solutionErr && (
                <div className="banner danger" style={{ marginBottom: 10 }}>
                  {solutionErr}
                </div>
              )}
              <textarea
                value={solutionDraft}
                onChange={(e) => setSolutionDraft(e.target.value)}
                placeholder="贴方案要点或全文…"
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
          <label>复盘结论</label>
          <div className="chip-row" style={{ alignSelf: "flex-start" }}>
            {OUTCOMES.map((o) => (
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

        {outcome === "standard" && (
          <div className="field">
            <label>用了哪个标准模块</label>
            <ModulePicker
              value={moduleId}
              onChange={setModuleId}
              disabled={reviewBusy}
            />
          </div>
        )}

        <div className="field">
          <label>复盘备注(可选)</label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="为什么定为此结论?有哪些可以吸收成标准模块的点?"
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
