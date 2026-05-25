"use client";

/**
 * SolutionAttachSection —— /detect/[id] 报告页底部 · Atelier Wave 2B
 *
 * 显示 3 种状态:
 *   1. lint 未通过 (high>0,无 case): 提示"修复 issues 后将自动归档为案例"
 *   2. 已归档无方案: 拖拽 docx 上传方案
 *   3. 已归档有方案: "已挂方案 xxx · [查看完整案例]"
 */

import * as React from "react";
import Link from "next/link";
import { Sprig } from "@/components/ui/Sprig";

interface InitialCase {
  id: string;
  outcome: string;
  solution: { id: string; title: string; source: string; filename: string | null } | null;
}

interface Props {
  runId: string;
  lintPassed: boolean;
  initialCase: InitialCase | null;
  canViewAdminCase?: boolean;
}

export function SolutionAttachSection({ runId, lintPassed, initialCase, canViewAdminCase = false }: Props) {
  const [caseInfo, setCaseInfo] = React.useState<InitialCase | null>(initialCase);
  const [drag, setDrag] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setBusy(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/runs/${runId}/attach-solution`, {
        method: "POST",
        body: fd,
      });
      const j = (await res.json()) as {
        caseId?: string;
        solutionId?: string;
        fileId?: string;
        error?: string;
        message?: string;
      };
      if (!res.ok || !j.caseId) throw new Error(j.message ?? j.error ?? `HTTP ${res.status}`);
      setCaseInfo({
        id: j.caseId,
        outcome: caseInfo?.outcome ?? "draft",
        solution: { id: j.solutionId!, title: file.name, source: "paired", filename: file.name },
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "上传失败");
    } finally {
      setBusy(false);
    }
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDrag(false);
    const file = e.dataTransfer.files?.[0];
    if (file) upload(file);
  }

  let body: React.ReactNode;

  if (!caseInfo && !lintPassed) {
    body = (
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
        <span style={{ fontSize: 20, flexShrink: 0 }}>💡</span>
        <p style={{ fontSize: 13, color: "var(--ink-2)", margin: 0, lineHeight: 1.65 }}>
          把高级别问题修复完,本次检测会<strong style={{ color: "var(--ink)" }}>自动归档</strong>为案例
          (高级别问题 = 0 时触发),届时可在此处补传配套方案。
        </p>
      </div>
    );
  } else if (caseInfo && caseInfo.solution) {
    body = (
      <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <span className="at-tag at-tag-ok" style={{ fontSize: 12 }}>✓ 已挂方案</span>
        <span style={{ fontFamily: "var(--font-display)", fontStyle: "italic", fontSize: 16, color: "var(--ink)" }}>
          {caseInfo.solution.filename ?? caseInfo.solution.title}
        </span>
        <span className="mono" style={{ fontSize: 11, color: "var(--ink-3)" }}>
          来源:{caseInfo.solution.source}
        </span>
      </div>
    );
  } else if (caseInfo) {
    body = (
      <>
        <p style={{ fontSize: 13, color: "var(--ink-2)", margin: "0 0 12px", lineHeight: 1.65 }}>
          <span className="at-tag at-tag-ok" style={{ marginRight: 8, fontSize: 11.5 }}>已归档</span>
          本次检测已归档为案例。可上传配套方案文档(可选,也可后续补传)。
        </p>
        {err && (
          <div style={{
            marginBottom: 10, padding: "10px 14px",
            background: "var(--terra-soft)", border: "1px solid oklch(0.85 0.10 30)",
            borderRadius: "var(--r)", fontSize: 13, color: "var(--terra)",
          }}>
            {err}
          </div>
        )}
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          onClick={() => !busy && inputRef.current?.click()}
          style={{
            border: `2px dashed ${drag ? "var(--terra)" : "var(--line)"}`,
            borderRadius: "var(--r-md)",
            padding: "32px 24px",
            textAlign: "center",
            background: drag ? "var(--terra-soft)" : "oklch(1 0 0 / 0.5)",
            cursor: busy ? "wait" : "pointer",
            transition: "background .15s, border-color .15s",
          }}
        >
          {busy ? (
            <div style={{ fontSize: 13.5, color: "var(--ink-2)" }}>上传中…</div>
          ) : (
            <>
              <div style={{ fontSize: 14, color: "var(--ink-2)", fontFamily: "var(--font-display)", fontStyle: "italic" }}>
                拖入或点击上传方案文档
              </div>
              <div className="mono" style={{ fontSize: 11, marginTop: 6, color: "var(--ink-3)" }}>
                只支持 .docx · ≤ 10 MB
              </div>
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            style={{ display: "none" }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload(f);
              e.target.value = "";
            }}
          />
        </div>
      </>
    );
  } else {
    body = (
      <p style={{ fontSize: 13, color: "var(--ink-3)", margin: 0 }}>
        本次检测没有问题但还没归档为案例,请刷新页面重试,或联系管理员。
      </p>
    );
  }

  return (
    <section
      style={{
        maxWidth: 960,
        margin: "0 auto 60px",
        padding: "0 24px",
      }}
    >
      {/* deckle separator */}
      <div className="at-deckle" style={{ margin: "32px 0 24px" }}>
        <Sprig size={18} />
      </div>

      <div className="at-card" style={{ padding: "22px 26px" }}>
        <header style={{
          display: "flex", alignItems: "baseline",
          justifyContent: "space-between", marginBottom: 14,
        }}>
          <div className="at-eyebrow">
            <span className="at-eyebrow-rule" />
            <span>SOLUTION · 配套方案</span>
          </div>
          {caseInfo && canViewAdminCase && (
            <Link
              href={`/admin/cases/${caseInfo.id}`}
              style={{ fontSize: 12, color: "var(--terra)", textDecoration: "none", fontFamily: "var(--font-display)", fontStyle: "italic" }}
            >
              查看完整案例 →
            </Link>
          )}
        </header>
        {body}
      </div>
    </section>
  );
}
