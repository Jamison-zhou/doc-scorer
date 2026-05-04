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
  const [translateOpen, setTranslateOpen] = React.useState(false);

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

  // D1:支持自然语言规则的 detector 白名单 (P5 phase = D4 + D10 flat list,D5 多类别)
  const TRANSLATABLE = new Set(["D4_vague_word", "D10_empty_reason", "D5_boundary_handling"]);
  const supportsTranslate = TRANSLATABLE.has(cur.detector_id);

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
          {supportsTranslate && (
            <button
              className="btn"
              type="button"
              disabled={busy}
              onClick={() => setTranslateOpen(true)}
              title="把自然语言指令翻译成字典 patch"
              style={{ borderColor: "var(--accent-line)", color: "var(--accent-strong)" }}
            >
              ✦ 用人话改
            </button>
          )}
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

      {translateOpen && supportsTranslate && (
        <TranslateModal
          detectorId={cur.detector_id}
          detectorLabel={`${cur.id} · ${cur.name}`}
          currentContent={currentContent}
          onClose={() => setTranslateOpen(false)}
          onApplied={async () => {
            setTranslateOpen(false);
            await mutate();
            router.refresh();
            setFlash({ msg: "已应用并保存", kind: "ok" });
          }}
        />
      )}
    </div>
  );
}

/* ============================================================
 * TranslateModal —— D1 试点:自然语言指令 → LLM 翻译成 patch → admin 确认应用
 *
 * stage:
 *   1. input: textarea + [翻译]
 *   2. preview: patch diff + before/after list + [应用并保存] / [改一下] / [取消]
 *   3. (失败) error banner
 * ============================================================ */
interface TranslateResult {
  patch: { added: string[]; removed: string[]; category?: string };
  preview: { before: string[]; after: string[]; category?: string; nextContent: unknown };
}

const EXAMPLES_BY_DETECTOR: Record<string, string[]> = {
  D4_vague_word: [
    "加『差不多』『大致上』到模糊词列表",
    "删掉『一些』和『若干』,这两个不模糊",
    "把所有跟时间相关的模糊词去掉",
  ],
  D10_empty_reason: [
    "加『按用户要求』到 reason 黑名单",
    "删掉『提升体验』,这个其实合理",
    "把所有『行业』开头的兜底短语都加进去",
  ],
  D5_boundary_handling: [
    "加『超时回滚』到失败关键词",
    "把『审批中』加到多用户场景标识",
    "删掉 read_verbs 里的『搜索』",
  ],
};

function summarizeContent(content: unknown): { totalWords: number; categories?: Array<{ name: string; count: number }> } {
  if (!content || typeof content !== "object") return { totalWords: 0 };
  const obj = content as Record<string, unknown>;
  const cats: Array<{ name: string; count: number }> = [];
  let total = 0;
  for (const [k, v] of Object.entries(obj)) {
    if (Array.isArray(v)) {
      cats.push({ name: k, count: v.length });
      total += v.length;
    }
  }
  return { totalWords: total, categories: cats.length > 1 ? cats : undefined };
}

function TranslateModal({
  detectorId,
  detectorLabel,
  currentContent,
  onClose,
  onApplied,
}: {
  detectorId: string;
  detectorLabel: string;
  currentContent: unknown;
  onClose: () => void;
  onApplied: () => void;
}) {
  const [instruction, setInstruction] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [llmRaw, setLlmRaw] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<TranslateResult | null>(null);
  const summary = React.useMemo(() => summarizeContent(currentContent), [currentContent]);
  const examples = EXAMPLES_BY_DETECTOR[detectorId] ?? EXAMPLES_BY_DETECTOR.D4_vague_word;

  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  async function translate(): Promise<void> {
    if (instruction.trim().length < 2) return;
    setBusy(true);
    setErr(null);
    setLlmRaw(null);
    try {
      const res = await fetch(`/api/admin/dictionaries/${detectorId}/translate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction: instruction.trim() }),
      });
      const j = (await res.json()) as {
        ok: boolean;
        patch?: TranslateResult["patch"];
        preview?: TranslateResult["preview"];
        error?: string;
        llm_raw?: string;
      };
      if (!j.ok) {
        setErr(j.error ?? `HTTP ${res.status}`);
        if (j.llm_raw) setLlmRaw(j.llm_raw);
        return;
      }
      setResult({ patch: j.patch!, preview: j.preview! });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "网络错误");
    } finally {
      setBusy(false);
    }
  }

  async function apply(): Promise<void> {
    if (!result) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/admin/dictionaries/${detectorId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: result.preview.nextContent,
          note: `nl: ${instruction.trim().slice(0, 80)}`,
        }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      onApplied();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "保存失败");
    } finally {
      setBusy(false);
    }
  }

  function reset(): void {
    setResult(null);
    setErr(null);
    setLlmRaw(null);
  }

  const noChange = result && result.patch.added.length === 0 && result.patch.removed.length === 0;

  return (
    <div
      onClick={onClose}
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
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: 600, maxWidth: "100%" }}>
        <div className="modal-head">
          <h3>✦ 用人话改字典 · {detectorId}</h3>
          <button className="x" type="button" onClick={onClose}>
            <svg className="icn" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
              <path d="M6 6l12 12M6 18 18 6" />
            </svg>
          </button>
        </div>

        {!result ? (
          <>
            <div className="modal-body">
              <div className="banner info" style={{ marginBottom: 14, alignItems: "flex-start", lineHeight: 1.6 }}>
                <div>
                  <b>{detectorLabel} · 怎么写指令</b>
                  <ul style={{ margin: "6px 0 0 16px", padding: 0, fontSize: 12, color: "var(--ink-2)" }}>
                    {examples.map((ex, i) => (
                      <li key={i}>&quot;{ex}&quot;</li>
                    ))}
                  </ul>
                  {summary.categories && (
                    <div className="muted-2 mono" style={{ fontSize: 11, marginTop: 8 }}>
                      该字典含 {summary.categories.length} 类:
                      {summary.categories.map((c, i) => (
                        <span key={c.name}>
                          {i > 0 && " · "}
                          {c.name}({c.count})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="field">
                <label>自然语言指令</label>
                <textarea
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  placeholder={examples[0]}
                  style={{
                    width: "100%",
                    minHeight: 90,
                    padding: "8px 10px",
                    font: "13px var(--font-sans)",
                    border: "1px solid var(--line)",
                    borderRadius: "var(--r)",
                    background: "var(--panel)",
                    resize: "vertical",
                    outline: "none",
                  }}
                />
                <span className="hint">
                  当前共 {summary.totalWords} 个词;LLM 输出 added/removed patch,你审核后再保存
                </span>
              </div>
              {err && (
                <div className="banner warn" style={{ marginTop: 8 }}>
                  {err}
                </div>
              )}
              {llmRaw && (
                <details style={{ marginTop: 8 }}>
                  <summary style={{ fontSize: 11.5, color: "var(--ink-3)", cursor: "pointer" }}>
                    查看 LLM 原始返回
                  </summary>
                  <pre className="mono" style={{ fontSize: 10.5, color: "var(--ink-3)", padding: "6px 8px", background: "var(--panel-2)", border: "1px solid var(--line)", borderRadius: 3, marginTop: 4, whiteSpace: "pre-wrap", maxHeight: 120, overflow: "auto" }}>
                    {llmRaw}
                  </pre>
                </details>
              )}
            </div>
            <div className="modal-foot">
              <span className="hint muted-2">用 active LLMConfig 翻译,代价约 1 次 LLM 调用</span>
              <span className="spacer" />
              <button className="btn ghost" type="button" onClick={onClose} disabled={busy}>取消</button>
              <button
                className="btn primary"
                type="button"
                disabled={busy || instruction.trim().length < 2}
                onClick={translate}
              >
                {busy ? "翻译中…" : "翻译"}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="modal-body">
              {noChange ? (
                <div className="banner warn" style={{ marginBottom: 12 }}>
                  LLM 没有产生任何 added 或 removed(可能新增的已存在,或删除的不在列表)。换个表述试试。
                </div>
              ) : (
                <>
                  <div style={{ fontSize: 12, color: "var(--ink-2)", marginBottom: 10 }}>
                    LLM 翻译结果
                    {result.patch.category && (
                      <>
                        ,目标类别{" "}
                        <span className="mono" style={{
                          fontSize: 11,
                          padding: "1px 6px",
                          background: "var(--accent-soft)",
                          border: "1px solid var(--accent-line)",
                          borderRadius: 3,
                          color: "var(--accent-strong)",
                        }}>
                          {result.patch.category}
                        </span>
                      </>
                    )}
                    (该类别 {result.preview.before.length} → {result.preview.after.length} 个词)
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 12 }}>
                    <div className="panel" style={{ padding: "10px 12px" }}>
                      <div style={{ fontSize: 11, color: "var(--ok)", fontWeight: 600, marginBottom: 6 }}>
                        + 新增 ({result.patch.added.length})
                      </div>
                      {result.patch.added.length === 0 ? (
                        <span className="muted-2" style={{ fontSize: 11 }}>—</span>
                      ) : (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                          {result.patch.added.map((w) => (
                            <span key={w} className="mono" style={{
                              fontSize: 11, padding: "1px 6px",
                              background: "var(--ok-soft)",
                              color: "var(--ok)",
                              borderRadius: 3,
                            }}>{w}</span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="panel" style={{ padding: "10px 12px" }}>
                      <div style={{ fontSize: 11, color: "var(--high)", fontWeight: 600, marginBottom: 6 }}>
                        − 删除 ({result.patch.removed.length})
                      </div>
                      {result.patch.removed.length === 0 ? (
                        <span className="muted-2" style={{ fontSize: 11 }}>—</span>
                      ) : (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                          {result.patch.removed.map((w) => (
                            <span key={w} className="mono" style={{
                              fontSize: 11, padding: "1px 6px",
                              background: "var(--high-soft)",
                              color: "var(--high)",
                              borderRadius: 3,
                              textDecoration: "line-through",
                            }}>{w}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <details style={{ fontSize: 11.5 }}>
                    <summary style={{ color: "var(--ink-3)", cursor: "pointer" }}>
                      展开应用后完整词表 ({result.preview.after.length})
                    </summary>
                    <div style={{
                      marginTop: 6,
                      padding: "8px 10px",
                      background: "var(--panel-2)",
                      border: "1px solid var(--line)",
                      borderRadius: "var(--r)",
                      fontSize: 11,
                      fontFamily: "var(--font-mono)",
                      maxHeight: 180,
                      overflow: "auto",
                      lineHeight: 1.7,
                    }}>
                      {result.preview.after.map((w, i) => (
                        <span key={i}>{w}{i < result.preview.after.length - 1 ? "、" : ""}</span>
                      ))}
                    </div>
                  </details>
                </>
              )}
              {err && <div className="banner warn" style={{ marginTop: 8 }}>{err}</div>}
            </div>
            <div className="modal-foot">
              <span className="hint muted-2">应用后立即写入新版本,旧版本入历史可回滚</span>
              <span className="spacer" />
              <button className="btn ghost" type="button" onClick={reset} disabled={busy}>改一下</button>
              <button className="btn ghost" type="button" onClick={onClose} disabled={busy}>取消</button>
              <button
                className="btn primary"
                type="button"
                disabled={busy || noChange === true}
                onClick={apply}
              >
                {busy ? "保存中…" : "应用并保存"}
              </button>
            </div>
          </>
        )}
      </div>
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
