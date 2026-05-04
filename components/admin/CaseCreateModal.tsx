"use client";

/**
 * CaseCreateModal —— admin 手动新建 case (P5 Phase A Task 5)
 *
 * 字段:
 *   - title (必填)
 *   - 关联 run vs 直接贴需求文本 (二选一,radio 切换)
 *     - 关联 run: 输入 runId (Phase A 简化,不做 dropdown 搜;PM 从其他页 copy)
 *     - 贴文本: textarea
 *   - 客户 / 行业 (非必填)
 *   - 方案文本 (非必填,P-5: textarea only)
 *
 * 提交:POST /api/admin/cases
 * 成功:回调 onCreated(caseId)
 */

import * as React from "react";

interface Props {
  onClose: () => void;
  onCreated: (caseId: string) => void;
}

export function CaseCreateModal({ onClose, onCreated }: Props) {
  const [title, setTitle] = React.useState("");
  const [reqMode, setReqMode] = React.useState<"manual" | "run">("manual");
  const [runId, setRunId] = React.useState("");
  const [manualReq, setManualReq] = React.useState("");
  const [client, setClient] = React.useState("");
  const [industry, setIndustry] = React.useState("");
  const [solutionText, setSolutionText] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [onClose, submitting]);

  async function submit() {
    setErr(null);

    // 客户端最小校验,详细 zod 在服务端
    if (!title.trim()) {
      setErr("title 必填");
      return;
    }
    if (reqMode === "run" && !runId.trim()) {
      setErr("请填 run id 或切换到「贴需求文本」");
      return;
    }
    if (reqMode === "manual" && !manualReq.trim()) {
      setErr("请贴需求文本或切换到「关联 run」");
      return;
    }

    setSubmitting(true);
    try {
      const body: Record<string, string> = { title: title.trim() };
      if (reqMode === "run") body.requirement_run_id = runId.trim();
      else body.manual_requirement = manualReq.trim();
      if (client.trim()) body.client_name = client.trim();
      if (industry.trim()) body.industry_tag = industry.trim();
      if (solutionText.trim()) body.solution_text = solutionText.trim();

      const res = await fetch("/api/admin/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const j = (await res.json()) as { id?: string; error?: string; message?: string };
      if (!res.ok || !j.id) {
        throw new Error(j.message ?? j.error ?? `HTTP ${res.status}`);
      }
      onCreated(j.id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "提交失败");
      setSubmitting(false);
    }
  }

  return (
    <div
      onClick={() => !submitting && onClose()}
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
      <div
        className="modal"
        onClick={(e) => e.stopPropagation()}
        style={{ width: 560 }}
      >
        <div className="modal-head">
          <h3>新建项目案例</h3>
          <button type="button" className="x" onClick={onClose} disabled={submitting}>
            ✕
          </button>
        </div>
        <div className="modal-body">
          {err && (
            <div className="banner danger" style={{ marginBottom: 12 }}>
              {err}
            </div>
          )}

          <div className="field">
            <label>案例标题 *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="如:智慧园区视频汇聚 - 客户 X"
              maxLength={120}
              disabled={submitting}
            />
            <span className="hint">≤ 120 字</span>
          </div>

          <div className="field">
            <label>需求来源 *</label>
            <div className="chip-row" style={{ alignSelf: "flex-start" }}>
              <button
                type="button"
                className={`chip ${reqMode === "manual" ? "on" : ""}`}
                onClick={() => setReqMode("manual")}
                disabled={submitting}
              >
                贴需求文本
              </button>
              <button
                type="button"
                className={`chip ${reqMode === "run" ? "on" : ""}`}
                onClick={() => setReqMode("run")}
                disabled={submitting}
              >
                关联已有 run
              </button>
            </div>
          </div>

          {reqMode === "manual" ? (
            <div className="field">
              <label>需求文本</label>
              <textarea
                value={manualReq}
                onChange={(e) => setManualReq(e.target.value)}
                placeholder="贴入需求原文 / 摘要(后续可在详情页编辑)"
                rows={6}
                style={{
                  padding: 10,
                  border: "1px solid var(--line)",
                  borderRadius: "var(--r)",
                  background: "var(--panel)",
                  fontSize: 12.5,
                  color: "var(--ink)",
                  fontFamily: "var(--font-sans)",
                  outline: "none",
                  resize: "vertical",
                }}
                disabled={submitting}
              />
            </div>
          ) : (
            <div className="field">
              <label>Detection Run ID</label>
              <input
                type="text"
                value={runId}
                onChange={(e) => setRunId(e.target.value)}
                placeholder="cuid (从 /admin/runlogs 复制)"
                style={{ fontFamily: "var(--font-mono)" }}
                disabled={submitting}
              />
              <span className="hint">该 run 必须未被其他 case 占用,否则返 409</span>
            </div>
          )}

          <div className="field-row">
            <div className="field">
              <label>客户</label>
              <input
                type="text"
                value={client}
                onChange={(e) => setClient(e.target.value)}
                placeholder="可空"
                maxLength={120}
                disabled={submitting}
              />
            </div>
            <div className="field">
              <label>行业</label>
              <input
                type="text"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="如:education / catering(可空)"
                maxLength={60}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="field">
            <label>方案文本(可选)</label>
            <textarea
              value={solutionText}
              onChange={(e) => setSolutionText(e.target.value)}
              placeholder="如有方案,贴文本一并存(也可后续在详情页补)"
              rows={5}
              style={{
                padding: 10,
                border: "1px solid var(--line)",
                borderRadius: "var(--r)",
                background: "var(--panel)",
                fontSize: 12.5,
                color: "var(--ink)",
                fontFamily: "var(--font-sans)",
                outline: "none",
                resize: "vertical",
              }}
              disabled={submitting}
            />
          </div>
        </div>
        <div className="modal-foot">
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose} disabled={submitting}>
            取消
          </button>
          <button type="button" className="btn primary" onClick={submit} disabled={submitting}>
            {submitting ? "创建中…" : "创建"}
          </button>
        </div>
      </div>
    </div>
  );
}
