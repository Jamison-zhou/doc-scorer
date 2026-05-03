"use client";

/**
 * DictionariesEditor —— P-5 字典维护 (P4 Phase 5 完整 CRUD)
 *
 * 改动 (vs Phase 3 只读版):
 *   - JSON pre → textarea, 直接编辑
 *   - 保存按钮:JSON.parse 通过 + dirty 时 enabled → PUT
 *   - 历史抽屉:用 SWR 拉 GET /api/admin/dictionaries/[detectorId] (替代 SSR
 *     推 props),保存后 mutate 自动重拉;每行加 "回滚" 按钮 → POST /rollback
 *   - 切换 tab / 切换 dict 时 draft 重置,有未保存改动会 confirm
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";

export interface DictTab {
  id: string;
  detector_id: string;
  name: string;
  desc: string;
  version: string;
  n: number;
  updated_by: string;
  updated_at: string | null;
  content: unknown;
  source: "db" | "code";
}

export interface HistoryEntry {
  version: string;
  changed_by: string;
  changed_at: string;
  diff_summary: Record<string, unknown> | null;
}

const Ico = ({ d }: { d: string }) => (
  <svg className="icn" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: d }} />
);
const I = {
  history: <Ico d='<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>' />,
  save: <Ico d='<path d="M5 4h11l4 4v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M8 4v5h7V4"/>' />,
  reset: <Ico d='<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>' />,
};

interface Props {
  tabs: DictTab[];
  initialActive: string;
  history: HistoryEntry[]; // SSR 初始,SWR 接管后忽略
}

interface DictApiData {
  dictionary: {
    id: string;
    detector_id: string;
    name: string;
    version: number;
    content: unknown;
    updated_by: string;
    updated_at: string;
  } | null;
  history: Array<{
    id: string;
    version: number;
    changed_by: string;
    changed_at: string;
    diff: Record<string, unknown> | null;
  }>;
}

export function DictionariesEditor({ tabs, initialActive }: Props) {
  const router = useRouter();
  const [active, setActive] = React.useState(initialActive);
  const cur = tabs.find((t) => t.id === active) ?? tabs[0];
  const [draft, setDraft] = React.useState<string>("");
  const [parseErr, setParseErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [flash, setFlash] = React.useState<{ msg: string; kind: "ok" | "err" } | null>(null);

  // 拉远端真数据 (含 history)
  const { data, mutate } = useSWR<DictApiData>(
    cur ? `/api/admin/dictionaries/${cur.detector_id}` : null,
    swrFetcher,
    { revalidateOnFocus: false },
  );

  // 切 tab 重置 draft
  React.useEffect(() => {
    if (!cur) return;
    setParseErr(null);
    const sourceContent = data?.dictionary?.content ?? cur.content;
    setDraft(prettyJson(sourceContent));
  }, [active, cur, data?.dictionary?.content]);

  React.useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 2400);
    return () => clearTimeout(t);
  }, [flash]);

  if (!cur) {
    return (
      <div className="page">
        <div className="page-head"><h1 className="page-title">字典维护</h1></div>
        <div style={{ padding: 32, textAlign: "center", color: "var(--ink-3)" }}>无可用字典定义。</div>
      </div>
    );
  }

  const dbDict = data?.dictionary ?? null;
  const currentContent = dbDict?.content ?? cur.content;
  const originalText = prettyJson(currentContent);
  const dirty = draft.trim() !== originalText.trim();

  function trySwitchTab(nextId: string): void {
    if (dirty && !confirm("有未保存的改动,确定切换?")) return;
    setActive(nextId);
  }

  function tryParse(): unknown | null {
    try {
      const parsed = JSON.parse(draft);
      setParseErr(null);
      return parsed;
    } catch (e) {
      setParseErr(e instanceof Error ? e.message : "JSON 解析错误");
      return null;
    }
  }

  async function save(): Promise<void> {
    const parsed = tryParse();
    if (parsed === null) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/dictionaries/${cur.detector_id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: parsed }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      const j = (await res.json()) as { version: number };
      setFlash({ msg: `已保存 v${j.version}`, kind: "ok" });
      await mutate();
      router.refresh();
    } catch (e) {
      setFlash({ msg: e instanceof Error ? e.message : "保存失败", kind: "err" });
    } finally {
      setBusy(false);
    }
  }

  async function rollback(version: number): Promise<void> {
    if (dirty && !confirm("有未保存改动,回滚后将丢失。继续?")) return;
    if (!confirm(`确定回滚到 v${version}?会写入新版本(版本号继续递增)。`)) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/admin/dictionaries/${cur.detector_id}/rollback?version=${version}`,
        { method: "POST" },
      );
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      const j = (await res.json()) as { version: number };
      setFlash({ msg: `已回滚到 v${version} (新版本 v${j.version})`, kind: "ok" });
      await mutate();
      router.refresh();
    } catch (e) {
      setFlash({ msg: e instanceof Error ? e.message : "回滚失败", kind: "err" });
    } finally {
      setBusy(false);
    }
  }

  const remoteHistory = data?.history ?? [];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">字典维护</h1>
          <p className="page-sub">检测器引用的规则数据 · 改动会立即影响下一次运行</p>
        </div>
        <div className="flex gap8">
          <button
            className="btn"
            type="button"
            disabled={!dirty || busy}
            onClick={() => {
              if (dirty && !confirm("放弃未保存改动?")) return;
              setDraft(originalText);
              setParseErr(null);
            }}
          >
            {I.reset} 重置
          </button>
          <button
            className="btn primary"
            type="button"
            disabled={!dirty || busy || !!parseErr}
            onClick={save}
          >
            {I.save} 保存
          </button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 16, alignItems: "flex-start" }}>
        <div className="dict-shell">
          {/* tabs */}
          <div className="dict-tabs">
            <div
              style={{
                fontSize: 10.5, color: "var(--ink-3)", textTransform: "uppercase",
                letterSpacing: "0.04em", padding: "6px 10px 8px", fontWeight: 600,
              }}
            >
              检测器
            </div>
            {tabs.map((t) => (
              <div
                key={t.id}
                className={`dict-tab ${active === t.id ? "on" : ""}`}
                onClick={() => trySwitchTab(t.id)}
              >
                <span className="id">{t.id}</span>
                <span style={{ flex: 1 }}>{t.name}</span>
                <span className="n">{t.n.toLocaleString()}</span>
              </div>
            ))}
          </div>

          {/* body */}
          <div className="dict-body">
            <div className="dict-head">
              <span className="title">{cur.id} · {cur.name}</span>
              <span className="ver">v{dbDict?.version ?? cur.version}</span>
              <span className="meta">
                {cur.n.toLocaleString()} 条 ·{" "}
                {dbDict ? (
                  <>上次更新 {fmt(dbDict.updated_at)} · by {dbDict.updated_by}</>
                ) : (
                  <span style={{ color: "var(--ink-4)" }}>code-default(未持久化,首次保存即创建)</span>
                )}
                {dirty && (
                  <span style={{ marginLeft: 8, color: "var(--warn)", fontWeight: 600 }}>● 未保存</span>
                )}
              </span>
            </div>

            <div className="json-edit" style={{ gridTemplateColumns: "1fr 240px" }}>
              <textarea
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (parseErr) setParseErr(null); // 边写边清除旧 error
                }}
                onBlur={() => tryParse()}
                spellCheck={false}
                style={{
                  margin: 0,
                  padding: "10px 14px",
                  font: "12px/1.65 var(--font-mono)",
                  color: "var(--ink)",
                  background: "oklch(0.98 0.008 80)",
                  border: 0,
                  resize: "vertical",
                  minHeight: 380,
                  maxHeight: 600,
                  outline: "none",
                  whiteSpace: "pre",
                }}
              />
              <div className="schema">
                <h6>关于</h6>
                <div style={{ fontFamily: "var(--font-sans)", fontSize: 11.5, color: "var(--ink-2)", lineHeight: 1.65 }}>
                  {cur.desc}
                </div>

                <h6 style={{ marginTop: 14 }}>检测器 ID</h6>
                <div className="mono" style={{ fontSize: 11, color: "var(--ink-3)" }}>{cur.detector_id}</div>

                {parseErr && (
                  <>
                    <h6 style={{ marginTop: 14, color: "var(--high)" }}>JSON 解析错误</h6>
                    <div className="mono" style={{ fontSize: 11, color: "var(--high)", lineHeight: 1.5, whiteSpace: "pre-wrap" }}>
                      {parseErr}
                    </div>
                  </>
                )}

                {dirty && !parseErr && (
                  <>
                    <h6 style={{ marginTop: 14 }}>diff</h6>
                    <div className="mono" style={{ fontSize: 11, color: "var(--ink-3)" }}>
                      字符数 {originalText.length} → {draft.length}
                      <span style={{ color: draft.length > originalText.length ? "var(--ok)" : "var(--high)", marginLeft: 6 }}>
                        ({draft.length > originalText.length ? "+" : ""}{draft.length - originalText.length})
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="dict-foot">
              <span className="diff" style={{ fontSize: 11 }}>
                <b>使用提示</b>:JSON 必须合法 (textarea 失焦自动校验);保存后旧版本入 DictionaryHistory 可回滚。
              </span>
              <span className="spacer" />
              <span className="muted-2 mono" style={{ fontSize: 10.5 }}>
                {dirty ? `draft ${draft.length} chars` : `synced ${originalText.length} chars`}
              </span>
            </div>
          </div>
        </div>

        {/* history */}
        <div className="hist">
          <div className="head">
            <h4>历史版本</h4>
            <span className="right">
              {cur.id} · {remoteHistory.length} 个
            </span>
          </div>
          {remoteHistory.length === 0 ? (
            <div style={{ padding: "20px 14px", textAlign: "center", color: "var(--ink-3)", fontSize: 12 }}>
              {dbDict ? "暂无历史版本" : "尚未保存到 db,无历史"}
            </div>
          ) : (
            remoteHistory.map((h) => (
              <div className="hist-row" key={h.id}>
                <div className="v">
                  v{h.version}
                </div>
                <div className="by">
                  <span className="who">{h.changed_by}</span>
                  <span className="ts">{fmt(h.changed_at)}</span>
                </div>
                {h.diff && (
                  <div className="summary mono" style={{ fontSize: 10.5 }}>
                    {Object.entries(h.diff).slice(0, 3).map(([k, v]) => `${k}=${String(v).slice(0, 18)}`).join(" · ")}
                  </div>
                )}
                <div style={{ marginTop: 6 }}>
                  <button
                    className="btn ghost sm"
                    type="button"
                    disabled={busy}
                    onClick={() => rollback(h.version)}
                    style={{ padding: "2px 8px", fontSize: 11 }}
                  >
                    回滚到此版本
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="muted" style={{ fontSize: 11.5, marginTop: 14, lineHeight: 1.7 }}>
        · D1 / D3 不暴露字典(纯 LLM 驱动)。<br />
        · 字典 schema 见 <span className="mono">lib/domain/detectors/types.ts</span>;
          代码默认值在 <span className="mono">lib/domain/detectors/defaults.ts</span>。<br />
        · 保存后下一次 detector 运行立即用新版本(无 cache)。
      </div>

      {flash && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            left: "50%",
            transform: "translateX(-50%)",
            background: flash.kind === "ok" ? "var(--ok)" : "var(--bad)",
            color: "oklch(1 0 0)",
            padding: "8px 14px",
            borderRadius: "var(--r-md)",
            fontSize: 12.5,
            zIndex: 200,
            boxShadow: "var(--shadow-pop)",
          }}
        >
          {flash.msg}
        </div>
      )}
    </div>
  );
}

function prettyJson(v: unknown): string {
  try { return JSON.stringify(v, null, 2); } catch { return String(v); }
}

function fmt(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
