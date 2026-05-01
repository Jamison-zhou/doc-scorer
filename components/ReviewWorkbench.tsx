"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FullResult, ProposalReview, Scoring } from "@/lib/types";
import { resolveFinal } from "@/lib/resolveFinal";
import { makeReviewsWriter } from "@/lib/sessionStore";
import ProposalCard from "@/components/ProposalCard";
import ReviewProgress from "@/components/ReviewProgress";

interface Props {
  result: FullResult;
  runId: string | null;
  fileName: string;
  onReset: () => void;
  onShowLog: () => void;
}

export default function ReviewWorkbench({ result, runId, fileName, onReset, onShowLog }: Props) {
  const { extraction, scoring, proposals } = result;

  // 初始化 reviews：先尝试从 sessionStorage 恢复；否则每条 proposal 预填 pending
  const [reviews, setReviews] = useState<Map<number, ProposalReview>>(() => {
    if (runId) {
      const tempWriter = makeReviewsWriter(() => runId);
      const saved = tempWriter.load(runId);
      if (saved) return saved;
    }
    const m = new Map<number, ProposalReview>();
    proposals.forEach((p) => m.set(p.seq, { seq: p.seq, status: "pending" }));
    return m;
  });

  const writerRef = useRef(makeReviewsWriter(() => runId));

  // 每次 reviews 变更后 debounce 写入 sessionStorage
  useEffect(() => {
    if (runId) writerRef.current.save(runId, reviews);
  }, [reviews, runId]);

  // 组件卸载时 cancel 在飞的 timer
  useEffect(() => {
    const writer = writerRef.current;
    return () => writer.cancel();
  }, []);

  const [newScoring, setNewScoring] = useState<Scoring | null>(null);
  const [rescoring, setRescoring] = useState(false);
  const [downloading, setDownloading] = useState(false);

  // 解锁判定：所有 proposal 都被显式合议过
  const allReviewed =
    proposals.length === 0 ||
    proposals.every((p) => {
      const r = reviews.get(p.seq);
      return r && r.status !== "pending";
    });

  const updateReview = (next: ProposalReview) => {
    setReviews((prev) => {
      const m = new Map(prev);
      m.set(next.seq, next);
      return m;
    });
    setNewScoring(null);
  };

  const acceptRemaining = () => {
    setReviews((prev) => {
      const m = new Map(prev);
      proposals.forEach((p) => {
        const r = m.get(p.seq);
        if (r?.status === "pending") {
          m.set(p.seq, { seq: p.seq, status: "accepted" });
        }
      });
      return m;
    });
  };

  const { requirements: effectiveRequirements, warnings: resolveWarnings } = useMemo(() => {
    return resolveFinal(extraction.requirements, proposals, reviews);
  }, [extraction.requirements, proposals, reviews]);

  useEffect(() => {
    if (resolveWarnings.length > 0) {
      console.warn("[ReviewWorkbench] resolveFinal warnings:", resolveWarnings);
    }
  }, [resolveWarnings]);

  const doRescore = async () => {
    setRescoring(true);
    try {
      const res = await fetch("/api/rescore", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          extraction,
          requirements: effectiveRequirements,
          originalRequirements: extraction.requirements,
          origin_run_id: runId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "复评失败");
      setNewScoring(data.result?.scoring ?? null);
    } catch (e) {
      alert(`复评失败：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setRescoring(false);
    }
  };

  const doDownload = async () => {
    setDownloading(true);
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
      const cd = res.headers.get("Content-Disposition") ?? "";
      const m = cd.match(/filename="([^"]+)"/);
      a.download = m ? decodeURIComponent(m[1]) : "需求确认单-修订版.docx";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      const clear = window.confirm("docx 已下载。是否清空当前合议状态（清除后无法找回）？");
      if (clear) onReset();
    } catch (e) {
      alert(`下载失败：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setDownloading(false);
    }
  };

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!allReviewed) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [allReviewed]);

  return (
    <div className="flex">
      <section className="flex-1 min-w-0 px-6 sm:px-10 py-10 max-w-4xl">
        <div className="mb-8 pb-6 border-b border-rule">
          <div className="text-xs text-ink-mute mb-2">📄 {fileName}</div>
          <h2 className="text-xl font-semibold tracking-tight">{extraction.project_name || "需求确认单"}</h2>
          {scoring.verdict && (
            <p className="text-sm text-ink-soft mt-3 leading-relaxed max-w-[65ch]">{scoring.verdict}</p>
          )}
        </div>

        {result.meta?.truncated && (
          <div className="mb-6 px-4 py-3 border-l-2 border-warn bg-warn/5 text-sm text-ink">
            <span className="uppercase tracking-wider text-warn mr-2 text-xs">输出截断</span>
            文档过长，AI 输出被截断（部分 issue 或 proposal 可能不全）。建议拆分文档为 ≤8 需求/份后重传。
          </div>
        )}

        <ReviewProgress
          reviews={reviews}
          totalProposals={proposals.length}
          onAcceptRemaining={acceptRemaining}
        />

        {extraction.requirements
          .filter((r) => proposals.some((p) => p.seq === r.seq))
          .map((r) => {
            const p = proposals.find((pp) => pp.seq === r.seq) ?? null;
            const relatedIssues = p
              ? scoring.issues.filter((_, idx) => p.related_issue_ids.includes(idx))
              : [];
            const review = reviews.get(r.seq) ?? { seq: r.seq, status: "pending" as const };
            return (
              <ProposalCard
                key={r.seq}
                requirement={r}
                proposal={p}
                relatedIssues={relatedIssues}
                review={review}
                onChange={updateReview}
              />
            );
          })}

        {extraction.requirements.some((r) => !proposals.some((p) => p.seq === r.seq)) && (
          <details className="mt-8 text-sm">
            <summary className="cursor-pointer text-ink-mute hover:text-ink">
              无问题需求（折叠） ▸{" "}
              {extraction.requirements
                .filter((r) => !proposals.some((p) => p.seq === r.seq))
                .map((r) => String(r.seq).padStart(2, "0"))
                .join(", ")}
            </summary>
            <div className="mt-3 space-y-2">
              {extraction.requirements
                .filter((r) => !proposals.some((p) => p.seq === r.seq))
                .map((r) => (
                  <div key={r.seq} className="px-3 py-2 border-b border-rule text-sm">
                    <span className="num text-ink-mute mr-2">{String(r.seq).padStart(2, "0")}</span>
                    <span className="text-ink">{r.name}</span>
                  </div>
                ))}
            </div>
          </details>
        )}
      </section>

      <aside className="hidden lg:block w-[22rem] shrink-0 border-l border-rule bg-surface-2">
        <div className="sticky top-0 px-6 py-8 space-y-6">
          <div>
            <div className="text-xs uppercase tracking-wider text-ink-mute mb-2">原分</div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-semibold num">{scoring.total_score}</span>
              <span className="text-sm text-ink-mute">/ 100</span>
              <span className="ml-2 text-sm text-ink">{scoring.grade}</span>
            </div>
          </div>

          {newScoring && (
            <div className="border-t border-rule pt-4">
              <div className="text-xs uppercase tracking-wider text-ink-mute mb-2">复评后</div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-semibold num">{newScoring.total_score}</span>
                <span className="text-sm text-ink-mute">/ 100</span>
                <span
                  className={`ml-2 text-sm num ${
                    newScoring.total_score >= scoring.total_score ? "text-ok" : "text-bad"
                  }`}
                >
                  {newScoring.total_score >= scoring.total_score ? "+" : ""}
                  {newScoring.total_score - scoring.total_score}
                </span>
              </div>
            </div>
          )}

          <div className="border-t border-rule pt-4 space-y-2">
            <button
              type="button"
              onClick={doRescore}
              disabled={!allReviewed || rescoring}
              title={!allReviewed ? "请先合议完所有改写建议" : ""}
              className="w-full h-9 px-4 text-sm border border-rule-strong hover:bg-surface disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150"
            >
              {rescoring ? "复评中…" : "复评（可选）"}
            </button>
            <button
              type="button"
              onClick={doDownload}
              disabled={!allReviewed || downloading}
              title={!allReviewed ? "请先合议完所有改写建议" : ""}
              className="w-full h-9 px-4 text-sm font-medium text-surface bg-ink hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150"
            >
              {downloading ? "生成中…" : "下载新 docx"}
            </button>
          </div>

          <div className="border-t border-rule pt-4 space-y-2 text-xs">
            <button onClick={onShowLog} className="text-ink-mute hover:text-accent block">
              · 诊断（查看本次评分日志）
            </button>
            <button onClick={onReset} className="text-ink-mute hover:text-ink block">
              · 评分新文档
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
