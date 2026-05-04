"use client";

/**
 * SolutionAttachSection —— /detect/[id] 报告页底部 (P5 Phase A Task 7)
 *
 * 显示 3 种状态:
 *   1. lint 未通过 (high>0,无 case): 提示"修复 issues 后将自动归档为案例"
 *   2. 已归档无方案: 拖拽 docx 上传方案
 *   3. 已归档有方案: "已挂方案 xxx · [查看完整案例]"
 *
 * 上传走 POST /api/runs/[runId]/attach-solution (multipart docx)
 */

import * as React from "react";
import Link from "next/link";

interface InitialCase {
  id: string;
  outcome: string;
  solution: { id: string; title: string; source: string; filename: string | null } | null;
}

interface Props {
  runId: string;
  lintPassed: boolean;
  initialCase: InitialCase | null;
}

export function SolutionAttachSection({ runId, lintPassed, initialCase }: Props) {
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

  // 状态分支
  let body: React.ReactNode;
  if (!caseInfo && !lintPassed) {
    body = (
      <div className="muted" style={{ fontSize: 12.5 }}>
        💡 把高级别问题修复完,本次检测会<b>自动归档</b>为案例(高级别问题 = 0 时触发),届时可在此处补传配套方案。
      </div>
    );
  } else if (caseInfo && caseInfo.solution) {
    body = (
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <span style={{ fontSize: 13 }}>
          ✓ 已挂方案:<b>{caseInfo.solution.filename ?? caseInfo.solution.title}</b>
        </span>
        <span className="muted-2" style={{ fontSize: 11.5 }}>
          (来源:{caseInfo.solution.source})
        </span>
      </div>
    );
  } else if (caseInfo) {
    // 已归档但无方案 → dropzone
    body = (
      <>
        <div className="muted" style={{ fontSize: 12.5, marginBottom: 8 }}>
          ✅ 本次检测已归档为案例。可以上传配套方案文档(可选,也可后续补传)。
        </div>
        {err && (
          <div className="banner danger" style={{ marginBottom: 10 }}>
            {err}
          </div>
        )}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          onClick={() => !busy && inputRef.current?.click()}
          style={{
            border: `2px dashed ${drag ? "var(--accent-strong)" : "var(--line)"}`,
            borderRadius: "var(--r-md)",
            padding: "28px 20px",
            textAlign: "center",
            background: drag ? "var(--accent-soft)" : "var(--panel-2)",
            cursor: busy ? "wait" : "pointer",
            transition: "background .15s, border-color .15s",
          }}
        >
          {busy ? (
            <div style={{ fontSize: 13, color: "var(--ink-2)" }}>上传中…</div>
          ) : (
            <>
              <div style={{ fontSize: 13, color: "var(--ink-2)" }}>
                📎 拖入或点击上传方案文档
              </div>
              <div className="muted-2" style={{ fontSize: 11, marginTop: 4 }}>
                只支持 .docx,≤ 10 MB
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
    // lintPassed=true 但 caseInfo=null → 异常 (auto-archive 失败 / Phase A 早期 race)
    body = (
      <div className="muted" style={{ fontSize: 12.5 }}>
        本次检测没有问题但还没归档为案例,请刷新页面重试,或联系管理员。
      </div>
    );
  }

  return (
    <main
      style={{
        maxWidth: 960,
        margin: "0 auto 60px",
        padding: "0 24px",
      }}
    >
      <section
        className="panel"
        style={{
          padding: "16px 18px",
          marginTop: 12,
        }}
      >
        <header style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 10 }}>
          <h2 style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>
            📎 配套方案
          </h2>
          {caseInfo && (
            <Link
              href={`/admin/cases/${caseInfo.id}`}
              className="muted"
              style={{ fontSize: 11.5, color: "var(--ink-3)", textDecoration: "none" }}
            >
              查看完整案例 →
            </Link>
          )}
        </header>
        {body}
      </section>
    </main>
  );
}
