"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  Issue,
  IssueType,
  Requirement,
  Extraction,
  Scoring,
  OptimizeResult,
  RequirementRewrite,
} from "@/lib/types";

const typeLabel: Record<IssueType, string> = {
  ambiguity: "歧义",
  missing_rule: "缺失规则",
  dev_question: "开发必问",
  global: "全局",
};

const typeColor: Record<IssueType, string> = {
  ambiguity: "oklch(0.62 0.008 60)",
  missing_rule: "oklch(0.62 0.13 75)",
  dev_question: "oklch(0.50 0.16 45)",
  global: "oklch(0.42 0.010 60)",
};

const priorityDot: Record<string, string> = {
  高: "oklch(0.50 0.18 30)",
  中: "oklch(0.62 0.13 75)",
  低: "oklch(0.55 0.06 60)",
};

const gradeMeta: Record<string, { tone: string; bg: string }> = {
  S: { tone: "oklch(0.45 0.12 145)", bg: "oklch(0.95 0.04 145)" },
  A: { tone: "oklch(0.40 0.04 60)", bg: "oklch(0.94 0.01 60)" },
  B: { tone: "oklch(0.55 0.13 75)", bg: "oklch(0.96 0.05 75)" },
  C: { tone: "oklch(0.50 0.18 30)", bg: "oklch(0.96 0.05 30)" },
};

function CheckIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

/* 简易字符级 diff */
function renderDiff(before: string, after: string): React.ReactNode {
  if (before === after) return <span>{after}</span>;
  let i = 0;
  while (i < before.length && i < after.length && before[i] === after[i]) i++;
  let j = 0;
  while (
    j < before.length - i &&
    j < after.length - i &&
    before[before.length - 1 - j] === after[after.length - 1 - j]
  ) {
    j++;
  }
  const commonStart = after.slice(0, i);
  const commonEnd = j > 0 ? after.slice(after.length - j) : "";
  const removed = before.slice(i, before.length - j);
  const added = after.slice(i, after.length - j);
  return (
    <span>
      {commonStart}
      {removed && <span className="line-through text-bad/70 bg-bad/5 px-0.5">{removed}</span>}
      {added && <span className="text-ok bg-ok/5 px-0.5">{added}</span>}
      {commonEnd}
    </span>
  );
}

interface EditDraft {
  name: string;
  description: string;
  reason: string;
}

export default function OptimizePanel({
  extraction,
  requirements,
  issues,
  originalScoring,
  originRunId,
  focusSeq,
  onClose,
}: {
  extraction: Pick<Extraction, "project_name" | "delivery_date" | "client_contact">;
  requirements: Requirement[];
  issues: Issue[];
  originalScoring: Scoring;
  originRunId?: string | null;
  focusSeq?: number;
  onClose: () => void;
}) {
  const visibleIssues = useMemo(() => {
    if (focusSeq === undefined) return issues;
    return issues.filter((it) => it.seq === focusSeq || it.seq === 0);
  }, [issues, focusSeq]);

  const [selected, setSelected] = useState<Set<number>>(
    new Set(visibleIssues.map((_, i) => i))
  );
  const [phase, setPhase] = useState<"select" | "loading" | "result" | "error">("select");
  const [optResult, setOptResult] = useState<OptimizeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedSeq, setCopiedSeq] = useState<number | null>(null);

  // 改写后的需求映射（seq → 当前生效版本，含用户二次编辑）
  const [localRewrites, setLocalRewrites] = useState<Map<number, RequirementRewrite>>(
    new Map()
  );

  // 行内编辑
  const [editingSeq, setEditingSeq] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);

  // 复评
  const [rescoring, setRescoring] = useState(false);
  const [newScoring, setNewScoring] = useState<Scoring | null>(null);
  const [rescoreRunId, setRescoreRunId] = useState<string | null>(null);
  const [rescoreError, setRescoreError] = useState<string | null>(null);

  // 下载
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !editingSeq && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, editingSeq]);

  const reqMap = useMemo(() => {
    const m = new Map<number, Requirement>();
    requirements.forEach((r) => m.set(r.seq, r));
    return m;
  }, [requirements]);

  /** 当前生效的需求列表（合并 localRewrites 到原 requirements） */
  const effectiveRequirements = useMemo<Requirement[]>(() => {
    return requirements.map((r) => {
      const rw = localRewrites.get(r.seq);
      if (!rw) return r;
      return {
        ...r,
        name: rw.name,
        description: rw.description,
        reason: rw.reason,
      };
    });
  }, [requirements, localRewrites]);

  const toggle = (i: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };
  const allSelected = selected.size === visibleIssues.length;
  const toggleAll = () =>
    setSelected(allSelected ? new Set() : new Set(visibleIssues.map((_, i) => i)));

  const apply = async () => {
    setPhase("loading");
    setError(null);
    setNewScoring(null);
    setRescoreError(null);
    try {
      const chosenIssues = visibleIssues.filter((_, i) => selected.has(i));
      const res = await fetch("/api/optimize", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requirements, issues: chosenIssues }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "优化失败");
      const r = data as OptimizeResult;
      setOptResult(r);
      // 把 AI 改写写入 localRewrites
      const m = new Map<number, RequirementRewrite>();
      r.rewrites.forEach((rw) => m.set(rw.seq, rw));
      setLocalRewrites(m);
      setPhase("result");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase("error");
    }
  };

  /* ---------- 行内编辑 ---------- */

  const startEdit = (seq: number) => {
    const cur = localRewrites.get(seq);
    const orig = reqMap.get(seq);
    setEditingSeq(seq);
    setEditDraft({
      name: cur?.name ?? orig?.name ?? "",
      description: cur?.description ?? orig?.description ?? "",
      reason: cur?.reason ?? orig?.reason ?? "",
    });
  };
  const cancelEdit = () => {
    setEditingSeq(null);
    setEditDraft(null);
  };
  const saveEdit = () => {
    if (editingSeq == null || !editDraft) return;
    setLocalRewrites((prev) => {
      const m = new Map(prev);
      const existing = m.get(editingSeq);
      m.set(editingSeq, {
        seq: editingSeq,
        name: editDraft.name,
        description: editDraft.description,
        reason: editDraft.reason,
        applied_issue_ids: existing?.applied_issue_ids,
        notes: existing?.notes ? `${existing.notes}（已被用户手工编辑）` : "已被用户手工编辑",
      });
      return m;
    });
    setNewScoring(null); // 编辑后旧的复评结果失效
    setEditingSeq(null);
    setEditDraft(null);
  };

  /* ---------- 复评 ---------- */

  const doRescore = async () => {
    setRescoring(true);
    setRescoreError(null);
    try {
      const res = await fetch("/api/rescore", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          extraction,
          requirements: effectiveRequirements,
          origin_run_id: originRunId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "复评失败");
      const sc = (data.result as { scoring?: Scoring })?.scoring;
      if (!sc) throw new Error("复评返回缺少 scoring 字段");
      setNewScoring(sc);
      setRescoreRunId(data.runId ?? null);
    } catch (e) {
      setRescoreError(e instanceof Error ? e.message : String(e));
    } finally {
      setRescoring(false);
    }
  };

  /* ---------- 下载 ---------- */

  const doDownload = async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ extraction, requirements: effectiveRequirements }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error ?? "导出失败");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      // 文件名从响应头里抠
      const cd = res.headers.get("Content-Disposition") ?? "";
      const m = cd.match(/filename="([^"]+)"/);
      a.download = m ? decodeURIComponent(m[1]) : "requirements-修订版.docx";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      setDownloadError(e instanceof Error ? e.message : String(e));
    } finally {
      setDownloading(false);
    }
  };

  /* ---------- 复制 ---------- */

  const copyOne = async (seq: number) => {
    const cur = localRewrites.get(seq);
    const orig = reqMap.get(seq);
    if (!cur && !orig) return;
    const r = cur ?? {
      seq,
      name: orig!.name,
      description: orig!.description,
      reason: orig!.reason ?? "",
    };
    const text = `【${r.seq}. ${r.name}】\n${r.description}\n\n背景：${r.reason}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSeq(seq);
      setTimeout(() => setCopiedSeq(null), 1500);
    } catch {
      /* */
    }
  };
  const copyAll = async () => {
    const text = effectiveRequirements
      .map((r) => `【${r.seq}. ${r.name}】\n${r.description}\n\n背景：${r.reason ?? ""}`)
      .join("\n\n---\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSeq(-1);
      setTimeout(() => setCopiedSeq(null), 1500);
    } catch {
      /* */
    }
  };

  const totalScore = originalScoring.total_score;
  const newTotal = newScoring?.total_score ?? null;
  const delta = newTotal != null ? newTotal - totalScore : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/30 flex items-stretch justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-surface border-l border-rule overflow-y-auto flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* sticky header */}
        <div className="sticky top-0 z-10 bg-surface border-b border-rule px-6 py-4 flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-wider text-ink-mute">
              一键优化
              {focusSeq !== undefined && (
                <span className="ml-2 text-accent normal-case">
                  · 仅需求 #{String(focusSeq).padStart(2, "0")}
                </span>
              )}
            </div>
            <div className="text-sm text-ink mt-0.5">
              {phase === "select" && "勾选要应用的修改建议"}
              {phase === "loading" && "AI 改写中…"}
              {phase === "result" && "改写完成 · 可二次编辑、复评、下载"}
              {phase === "error" && "出错了"}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-ink-mute hover:text-ink text-xl leading-none w-6 h-6 flex items-center justify-center"
            aria-label="关闭"
          >
            ×
          </button>
        </div>

        {/* SELECT PHASE */}
        {phase === "select" && (
          <>
            <div className="flex-1 px-6 py-4">
              {visibleIssues.length === 0 ? (
                <div className="py-16 text-center text-sm text-ink-mute">没有可应用的建议。</div>
              ) : (
                <>
                  <div className="flex items-center justify-between mb-3 pb-3 border-b border-rule">
                    <button
                      type="button"
                      onClick={toggleAll}
                      className="text-xs text-ink-mute hover:text-ink transition-colors duration-150"
                    >
                      {allSelected ? "全部取消" : "全部勾选"}
                    </button>
                    <span className="text-xs text-ink-mute">
                      已选 <span className="num text-ink font-medium">{selected.size}</span> /{" "}
                      <span className="num">{visibleIssues.length}</span>
                    </span>
                  </div>

                  <div className="space-y-1">
                    {visibleIssues.map((it, i) => {
                      const checked = selected.has(i);
                      return (
                        <label
                          key={i}
                          className="flex gap-3 px-2 py-2.5 cursor-pointer hover:bg-surface-2 transition-colors duration-150 border-b border-rule last:border-b-0"
                        >
                          <span
                            className={`shrink-0 w-4 h-4 mt-0.5 grid place-items-center transition-colors duration-150 ${
                              checked ? "bg-ink text-surface" : "bg-surface border border-rule-strong"
                            }`}
                            style={{ borderRadius: 2 }}
                          >
                            {checked && <CheckIcon />}
                          </span>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggle(i)}
                            className="sr-only"
                          />
                          <span className="flex-1 min-w-0">
                            <span className="flex items-center gap-2 flex-wrap mb-1">
                              <span
                                className="inline-block w-1.5 h-1.5 rounded-full"
                                style={{ background: priorityDot[it.priority] ?? priorityDot["低"] }}
                                aria-hidden
                              />
                              <span
                                className="text-xs font-medium"
                                style={{ color: typeColor[it.type] }}
                              >
                                {typeLabel[it.type]}
                              </span>
                              <span className="text-xs text-ink-faint">· 优先级 {it.priority}</span>
                              <span className="text-xs text-ink-mute">
                                · {it.seq === 0 ? "全局" : `需求 ${String(it.seq).padStart(2, "0")}`}
                              </span>
                              {!it.rewrite && (
                                <span className="text-xs text-ink-faint italic">
                                  · AI 将做合理假设
                                </span>
                              )}
                            </span>
                            {it.quote && (
                              <span className="block text-xs font-mono text-ink-soft mb-0.5">
                                「{it.quote}」
                              </span>
                            )}
                            <span className="block text-sm text-ink-soft leading-relaxed">
                              {it.problem}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            <div className="sticky bottom-0 bg-surface border-t border-rule px-6 py-4 flex items-center justify-between gap-3">
              <p className="text-xs text-ink-mute">
                AI 会根据所选 issues 生成改写后的需求文本。预计 15-30 秒。
              </p>
              <button
                type="button"
                onClick={apply}
                disabled={selected.size === 0}
                className="inline-flex items-center gap-2 h-9 px-4 text-sm font-medium text-surface bg-ink hover:bg-accent disabled:bg-ink-mute disabled:cursor-not-allowed transition-colors duration-150"
              >
                应用所选 ({selected.size})
              </button>
            </div>
          </>
        )}

        {/* LOADING PHASE */}
        {phase === "loading" && (
          <div className="flex-1 flex items-center justify-center py-20">
            <div className="flex flex-col items-center gap-4 text-ink-soft">
              <div className="w-6 h-6 border-2 border-ink-mute border-t-transparent rounded-full animate-spin" />
              <p className="text-sm">AI 正在改写，已应用 {selected.size} 条建议…</p>
            </div>
          </div>
        )}

        {/* ERROR PHASE */}
        {phase === "error" && error && (
          <div className="flex-1 px-6 py-6">
            <div className="px-4 py-3 border-l-2 border-accent bg-accent-tint">
              <div className="text-xs uppercase tracking-wider text-accent mb-1">出错了</div>
              <p className="text-sm text-ink">{error}</p>
            </div>
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setPhase("select")}
                className="text-xs text-ink-mute hover:text-ink transition-colors duration-150"
              >
                ← 回到选择
              </button>
            </div>
          </div>
        )}

        {/* RESULT PHASE */}
        {phase === "result" && optResult && (
          <>
            <div className="flex-1 px-6 py-4 space-y-8">
              {/* 分数对比块 */}
              <ScoreCompareCard
                originalScoring={originalScoring}
                newScoring={newScoring}
                rescoring={rescoring}
                rescoreError={rescoreError}
                onRescore={doRescore}
                hasUnsavedEdits={editingSeq !== null}
                rescoreRunId={rescoreRunId}
              />

              {/* 改写后的需求 */}
              {effectiveRequirements
                .filter((r) => localRewrites.has(r.seq))
                .map((r) => {
                  const orig = reqMap.get(r.seq);
                  if (!orig) return null;
                  const rw = localRewrites.get(r.seq)!;
                  const isEditing = editingSeq === r.seq;

                  return (
                    <article key={r.seq} className="space-y-4">
                      <div className="flex items-baseline justify-between gap-3 pb-2 border-b border-rule">
                        <h3 className="text-base font-medium text-ink">
                          <span className="num text-ink-mute mr-2">
                            {String(r.seq).padStart(2, "0")}
                          </span>
                          {orig.name}
                        </h3>
                        <div className="flex items-center gap-3 shrink-0">
                          {!isEditing && (
                            <>
                              <button
                                type="button"
                                onClick={() => startEdit(r.seq)}
                                className="text-xs text-ink-mute hover:text-accent transition-colors duration-150"
                              >
                                编辑
                              </button>
                              <button
                                type="button"
                                onClick={() => copyOne(r.seq)}
                                className={`text-xs transition-colors duration-150 ${
                                  copiedSeq === r.seq ? "text-ok" : "text-ink-mute hover:text-accent"
                                }`}
                              >
                                {copiedSeq === r.seq ? "已复制" : "复制此条"}
                              </button>
                            </>
                          )}
                          {isEditing && (
                            <>
                              <button
                                type="button"
                                onClick={cancelEdit}
                                className="text-xs text-ink-mute hover:text-ink transition-colors duration-150"
                              >
                                取消
                              </button>
                              <button
                                type="button"
                                onClick={saveEdit}
                                className="text-xs text-surface bg-ink hover:bg-accent px-2.5 py-1 transition-colors duration-150"
                              >
                                保存
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {isEditing && editDraft ? (
                        <EditForm draft={editDraft} setDraft={setEditDraft} />
                      ) : (
                        <DiffView orig={orig} after={r} />
                      )}

                      {!isEditing && rw.notes && (
                        <div className="text-xs text-ink-soft px-3 py-2 border-l-2 border-warn bg-warn/5">
                          <span className="uppercase tracking-wider text-warn mr-2">备注</span>
                          {rw.notes}
                        </div>
                      )}

                      {!isEditing && !!rw.applied_issue_ids?.length && (
                        <div className="text-xs text-ink-faint">
                          应用了 {rw.applied_issue_ids.length} 条建议
                        </div>
                      )}
                    </article>
                  );
                })}

              {/* global recommendations */}
              {!!optResult.global_recommendations?.length && (
                <div className="pt-4 border-t border-rule">
                  <h3 className="text-xs uppercase tracking-wider text-ink-mute mb-3">
                    全局改进建议（不属于具体某条需求）
                  </h3>
                  <ul className="space-y-2">
                    {optResult.global_recommendations.map((g, i) => (
                      <li
                        key={i}
                        className="text-sm text-ink-soft leading-relaxed flex gap-2.5"
                      >
                        <span className="text-ink-faint shrink-0">·</span>
                        <span>{g}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {!!optResult.skipped_issue_ids?.length && (
                <div className="pt-4 border-t border-rule text-xs text-ink-mute">
                  未应用的 issue 数：{optResult.skipped_issue_ids.length}（信息不足无法自动改写）
                </div>
              )}

              {downloadError && (
                <div className="px-3 py-2 border-l-2 border-accent bg-accent-tint text-sm text-ink">
                  下载失败：{downloadError}
                </div>
              )}
            </div>

            <div className="sticky bottom-0 bg-surface border-t border-rule px-6 py-4 flex items-center justify-between gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => setPhase("select")}
                className="text-xs text-ink-mute hover:text-ink transition-colors duration-150"
              >
                ← 重新选择
              </button>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={copyAll}
                  className={`inline-flex items-center gap-2 h-9 px-4 text-sm transition-colors duration-150 border ${
                    copiedSeq === -1
                      ? "bg-ok/10 text-ok border-ok"
                      : "bg-surface text-ink hover:bg-surface-2 border-rule-strong"
                  }`}
                >
                  {copiedSeq === -1 ? "已复制全部" : "复制全部"}
                </button>
                <button
                  type="button"
                  onClick={doDownload}
                  disabled={downloading}
                  className="inline-flex items-center gap-2 h-9 px-4 text-sm font-medium text-surface bg-ink hover:bg-accent disabled:bg-ink-mute transition-colors duration-150"
                >
                  {downloading ? "生成中…" : "下载新 docx"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ---------- 子组件：分数对比卡 ---------- */
function ScoreCompareCard({
  originalScoring,
  newScoring,
  rescoring,
  rescoreError,
  onRescore,
  hasUnsavedEdits,
  rescoreRunId,
}: {
  originalScoring: Scoring;
  newScoring: Scoring | null;
  rescoring: boolean;
  rescoreError: string | null;
  onRescore: () => void;
  hasUnsavedEdits: boolean;
  rescoreRunId: string | null;
}) {
  const orig = originalScoring.total_score;
  const next = newScoring?.total_score ?? null;
  const delta = next != null ? next - orig : null;

  return (
    <div className="border border-rule bg-surface-2 px-5 py-4">
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <h3 className="text-xs uppercase tracking-wider text-ink-mute">分数对比</h3>
        {hasUnsavedEdits && (
          <span className="text-xs text-warn">编辑中，先保存再复评</span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-4 items-center">
        {/* 原分数 */}
        <div>
          <div className="text-[10px] tracking-wider text-ink-faint mb-1">原分</div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold num">{orig}</span>
            <span className="text-xs text-ink-mute">/100</span>
            <GradePill grade={originalScoring.grade} />
          </div>
        </div>

        {/* 中间箭头 + delta */}
        <div className="text-center">
          {next == null ? (
            <span className="text-2xl text-ink-faint">→</span>
          ) : (
            <div>
              <div className="text-2xl text-ink-mute">→</div>
              <div
                className={`text-xs num font-medium mt-1 ${
                  delta != null && delta > 0
                    ? "text-ok"
                    : delta != null && delta < 0
                    ? "text-bad"
                    : "text-ink-mute"
                }`}
              >
                {delta != null && delta > 0 && "+"}
                {delta ?? 0}
              </div>
            </div>
          )}
        </div>

        {/* 新分数 */}
        <div>
          <div className="text-[10px] tracking-wider text-ink-faint mb-1">复评</div>
          {next == null ? (
            <button
              type="button"
              onClick={onRescore}
              disabled={rescoring || hasUnsavedEdits}
              className="text-sm text-ink bg-surface border border-rule-strong hover:border-ink hover:bg-surface px-3 py-1.5 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {rescoring ? "复评中…" : "应用并复评"}
            </button>
          ) : (
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-semibold num">{next}</span>
              <span className="text-xs text-ink-mute">/100</span>
              <GradePill grade={newScoring!.grade} />
              <button
                type="button"
                onClick={onRescore}
                disabled={rescoring}
                className="ml-2 text-xs text-ink-mute hover:text-accent transition-colors duration-150"
                title="再评一次"
              >
                ↻
              </button>
            </div>
          )}
        </div>
      </div>

      {newScoring && (
        <p className="text-xs text-ink-soft mt-3 leading-relaxed">{newScoring.verdict}</p>
      )}

      {rescoreError && (
        <div className="mt-3 px-3 py-2 border-l-2 border-accent bg-accent-tint text-sm text-ink">
          复评失败：{rescoreError}
        </div>
      )}

      {rescoreRunId && newScoring && (
        <div className="mt-2 text-xs text-ink-faint">
          复评 runId: <span className="font-mono">{rescoreRunId}</span>{" "}
          <a
            href={`/logs/${encodeURIComponent(rescoreRunId)}`}
            target="_blank"
            rel="noreferrer"
            className="text-ink-mute hover:text-accent transition-colors duration-150 ml-2"
          >
            查看日志 ↗
          </a>
        </div>
      )}
    </div>
  );
}

function GradePill({ grade }: { grade: string }) {
  const meta = gradeMeta[grade];
  if (!meta) return null;
  return (
    <span
      className="inline-flex items-center justify-center w-5 h-5 text-[11px] font-semibold num"
      style={{ background: meta.bg, color: meta.tone, borderRadius: 3 }}
    >
      {grade}
    </span>
  );
}

/* ---------- 子组件：编辑表单 ---------- */
function EditForm({
  draft,
  setDraft,
}: {
  draft: EditDraft;
  setDraft: (d: EditDraft | null) => void;
}) {
  return (
    <div className="space-y-3">
      <div>
        <div className="text-xs uppercase tracking-wider text-ink-mute mb-1">标题</div>
        <input
          type="text"
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          className="w-full bg-surface border border-rule-strong px-3 py-2 text-sm text-ink focus:outline-none focus:border-ink transition-colors duration-150"
        />
      </div>
      <div>
        <div className="text-xs uppercase tracking-wider text-ink-mute mb-1">描述</div>
        <textarea
          value={draft.description}
          onChange={(e) => setDraft({ ...draft, description: e.target.value })}
          rows={5}
          className="w-full bg-surface border border-rule-strong px-3 py-2 text-sm text-ink focus:outline-none focus:border-ink transition-colors duration-150 resize-y leading-relaxed"
        />
      </div>
      <div>
        <div className="text-xs uppercase tracking-wider text-ink-mute mb-1">业务背景</div>
        <textarea
          value={draft.reason}
          onChange={(e) => setDraft({ ...draft, reason: e.target.value })}
          rows={3}
          className="w-full bg-surface border border-rule-strong px-3 py-2 text-sm text-ink focus:outline-none focus:border-ink transition-colors duration-150 resize-y leading-relaxed"
        />
      </div>
    </div>
  );
}

/* ---------- 子组件：diff 视图 ---------- */
function DiffView({
  orig,
  after,
}: {
  orig: Requirement;
  after: { name: string; description: string; reason?: string };
}) {
  const blocks: { label: string; before: string; after: string }[] = [];
  if (orig.name !== after.name) blocks.push({ label: "标题", before: orig.name, after: after.name });
  if (orig.description !== after.description)
    blocks.push({ label: "描述", before: orig.description, after: after.description });
  if ((orig.reason ?? "") !== (after.reason ?? ""))
    blocks.push({ label: "业务背景", before: orig.reason ?? "", after: after.reason ?? "" });

  if (blocks.length === 0) {
    return <p className="text-sm text-ink-mute italic">（无变化）</p>;
  }

  return (
    <div className="space-y-4">
      {blocks.map((b) => (
        <div key={b.label}>
          <div className="text-xs uppercase tracking-wider text-ink-mute mb-1">{b.label}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="text-sm text-ink-soft p-3 bg-surface-2 border border-rule leading-relaxed">
              <div className="text-[10px] tracking-wider text-ink-faint mb-1">原文</div>
              {b.before || "（空）"}
            </div>
            <div className="text-sm text-ink p-3 bg-accent-tint/40 border border-accent/30 leading-relaxed">
              <div className="text-[10px] tracking-wider text-accent mb-1">改后</div>
              {renderDiff(b.before, b.after)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
