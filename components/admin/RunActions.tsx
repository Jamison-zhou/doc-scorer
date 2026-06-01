"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { BusyState, ConvertResp, DiffResp, RunActionsProps } from "./runActions/runActionsTypes";
import { shouldShowConvert } from "./runActions/runActionsModel";
import { DiffModal } from "./runActions/RunDiffModal";
import { PreviewModal } from "./runActions/RunPreviewModal";

export function RunActions({ runId, totalIssues, isCompleted, canConvert }: RunActionsProps) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<BusyState>(null);
  const [diffModal, setDiffModal] = React.useState<DiffResp | null>(null);
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  function viewOriginal(): void {
    setErr(null);
    setPreviewOpen(true);
  }

  async function convertToBreakdown(): Promise<void> {
    if (
      !confirm(
        "调用 AI 把本文档转成 B 级需求清单。\n大约 60-120 秒，会消耗 tokens。完成后会跳到需求转换模块查看。",
      )
    ) {
      return;
    }

    setBusy("convert");
    setErr(null);
    try {
      const res = await fetch("/api/admin/conversions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId }),
      });
      const body = (await res.json()) as ConvertResp;
      if (!res.ok || !body.id) {
        throw new Error(body.message ?? body.error ?? `HTTP ${res.status}`);
      }
      router.push(`/admin/conversions/${body.id}`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "转换失败");
      setBusy(null);
    }
  }

  async function fetchDiff(): Promise<void> {
    setBusy("diff");
    setErr(null);
    try {
      const res = await fetch(`/api/runs/${runId}/diff`);
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      const body = (await res.json()) as DiffResp;
      setDiffModal(body);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "对比失败");
    } finally {
      setBusy(null);
    }
  }

  async function rerun(): Promise<void> {
    if (
      !confirm(
        "用同一份文件重新跑一次检测。\n会创建新的检测记录，旧记录不变。",
      )
    ) {
      return;
    }

    setBusy("rerun");
    setErr(null);
    try {
      const res = await fetch(`/api/runs/${runId}/rerun`, { method: "POST" });
      const body = (await res.json()) as { ok?: boolean; newRunId?: string; message?: string };
      if (!res.ok || !body.newRunId) {
        throw new Error(body.message ?? `HTTP ${res.status}`);
      }
      router.push(`/admin/runlogs/${body.newRunId}`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "重新检测失败");
      setBusy(null);
    }
  }

  const showConvert = shouldShowConvert({ isCompleted, canConvert, totalIssues });

  return (
    <>
      {isCompleted !== false && (
        <button
          className="btn at-btn"
          type="button"
          disabled={busy !== null}
          onClick={viewOriginal}
          title="在线查看 docx 原文。优先使用 Word 转 PDF，失败后降级为浏览器端 docx 预览。"
        >
          查看原文
        </button>
      )}

      {showConvert && (
        <button
          className="btn at-btn"
          type="button"
          disabled={busy !== null}
          onClick={convertToBreakdown}
          title="把本文档转成 B 级需求清单"
        >
          {busy === "convert" ? "AI 生成中..." : "转换为需求清单"}
        </button>
      )}

      <button className="btn at-btn" type="button" disabled={busy !== null} onClick={fetchDiff}>
        {busy === "diff" ? "对比中..." : "对比上一次检测"}
      </button>
      <button className="btn primary at-btn at-btn-solid" type="button" disabled={busy !== null} onClick={rerun}>
        {busy === "rerun" ? "排队中..." : "重新检测"}
      </button>

      {err && (
        <span style={{ marginLeft: 8, fontSize: 12, color: "var(--terra)" }}>{err}</span>
      )}
      {diffModal && <DiffModal data={diffModal} onClose={() => setDiffModal(null)} />}
      {previewOpen && (
        <PreviewModal runId={runId} onClose={() => setPreviewOpen(false)} />
      )}
    </>
  );
}
