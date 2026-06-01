"use client";

import * as React from "react";
import type { ImportResult } from "./userTableTypes";
import { formatCsvFileSize, getVisibleImportErrors } from "./userTableModalModel";
import { I } from "./UserTableIcons";
import { UserModalShell } from "./UserModalShell";

export function CsvImportModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [file, setFile] = React.useState<File | null>(null);
  const [result, setResult] = React.useState<ImportResult | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const importErrors = result ? getVisibleImportErrors(result) : null;

  async function submit(): Promise<void> {
    if (!file) return;
    setErr(null);
    setSubmitting(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/admin/users/import-csv", { method: "POST", body: form });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      const j = (await res.json()) as ImportResult;
      setResult(j);
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "导入失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <UserModalShell title="批量导入 · CSV" onClose={onClose}>
      {!result ? (
        <>
          <div className="modal-body">
            <div className="banner info" style={{ marginBottom: 14, alignItems: "flex-start" }}>
              <div style={{ flex: 1 }}>
                <b>CSV 表头格式</b>
                <div className="mono" style={{ marginTop: 4, fontSize: 11.5 }}>
                  email, name, role[, daily_quota]
                </div>
                <div className="muted-2" style={{ marginTop: 4, fontSize: 11 }}>
                  即:邮箱、姓名、角色,daily_quota(每日配额,可选)
                </div>
                <div style={{ marginTop: 8 }}>
                  <a
                    href="/api/admin/users/import-csv/template"
                    download="users-template.csv"
                    style={{
                      fontSize: 11.5,
                      color: "var(--ink)",
                      textDecoration: "underline",
                      cursor: "pointer",
                    }}
                  >
                    📥 下载模板.csv (含表头 + 示例行)
                  </a>
                </div>
              </div>
            </div>
            <div
              style={{
                border: "1.5px dashed var(--line-strong)",
                borderRadius: "var(--r-md)",
                padding: "28px 16px",
                textAlign: "center",
                color: "var(--ink-3)",
                background: "var(--panel-2)",
              }}
            >
              <div style={{ marginBottom: 8 }}>
                <span className="icn" style={{ width: 22, height: 22 }}>{I.upload}</span>
              </div>
              {file ? (
                <div style={{ fontSize: 13, color: "var(--ink-2)" }}>
                  已选:<b className="mono">{file.name}</b>(<span className="mono">{formatCsvFileSize(file.size)}</span>)
                </div>
              ) : (
                <>
                  <div style={{ fontSize: 13, color: "var(--ink-2)" }}>
                    把 .csv 拖到这里 或{" "}
                    <label style={{ color: "var(--ink)", textDecoration: "underline", cursor: "pointer" }}>
                      选择文件
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        style={{ display: "none" }}
                        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                      />
                    </label>
                  </div>
                  <div style={{ fontSize: 11.5, marginTop: 4 }}>UTF-8,最大 1MB</div>
                </>
              )}
            </div>
            {err && (
              <div className="banner warn" style={{ marginTop: 8 }}>
                {err}
              </div>
            )}
          </div>
          <div className="modal-foot" style={{ display: "flex", alignItems: "center", padding: "12px 22px", borderTop: "1px solid var(--line)", gap: 8 }}>
            <span className="mono" style={{ fontSize: 11, color: "var(--ink-3)", flex: 1 }}>邮箱相同会更新已有用户的姓名 / 角色 / 配额。</span>
            <button className="at-btn" type="button" onClick={onClose} style={{ padding: "8px 16px", fontSize: 13 }}>取消</button>
            <button className="at-btn at-btn-solid" type="button" disabled={!file || submitting} onClick={submit} style={{ padding: "8px 16px", fontSize: 13 }}>
              {submitting ? "导入中…" : "开始导入"}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="modal-body">
            <div className="csv-stats">
              <div className="csv-stat"><div className="n tnum">{result.created}</div><div className="l">新增</div></div>
              <div className="csv-stat"><div className="n tnum">{result.updated}</div><div className="l">更新</div></div>
              <div className="csv-stat"><div className="n tnum">{result.skipped}</div><div className="l">跳过</div></div>
              <div className={`csv-stat ${result.errors.length > 0 ? "err" : ""}`}>
                <div className="n tnum">{result.errors.length}</div>
                <div className="l">失败</div>
              </div>
            </div>
            {importErrors && importErrors.visibleErrors.length > 0 && (
              <>
                <div style={{ fontSize: 12, color: "var(--ink-3)", marginBottom: 6 }}>
                  错误明细(已跳过这些行,其他行已写入)
                </div>
                <div className="csv-errors">
                  {importErrors.visibleErrors.map((e, i) => (
                    <div key={i}>
                      <span className="ln">L{e.line > 0 ? e.line : "?"}</span>
                      <span className="e">{e.message}</span>
                    </div>
                  ))}
                  {importErrors.remainingCount > 0 && (
                    <div className="ln" style={{ marginTop: 4 }}>…还有 {importErrors.remainingCount} 条</div>
                  )}
                </div>
              </>
            )}
          </div>
          <div className="modal-foot" style={{ display: "flex", justifyContent: "flex-end", padding: "12px 22px", borderTop: "1px solid var(--line)" }}>
            <button className="at-btn at-btn-solid" type="button" onClick={onClose} style={{ padding: "8px 16px", fontSize: 13 }}>完成</button>
          </div>
        </>
      )}
    </UserModalShell>
  );
}
