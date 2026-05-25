"use client";

/**
 * RunLogsTable —— /admin/runlogs 列表 + 30 天 collapsible 统计 (P4 Phase 2)
 *
 * 设计基线:Claude design handoff 的 P-3。
 *   - 顶部 collapsible "30 天统计":3 mini-card(Top detector / 耗时分位 / Token 用量)
 *   - filter-bar:搜索 input + 用户 select + 状态 5-chip + 计数
 *   - 表格:时间 / 用户 / 文件名 / 状态 badge / 高中低 sev3 / 耗时 / LLM 调用·token
 *   - 行点击 → /admin/runlogs/[id]
 *   - 失败行左侧 ink-shadow 标记
 *
 * Top detector mock:Phase 1 标记的占位,Phase 3 接 detection_report 聚合再换。
 */

import * as React from "react";
import Link from "next/link";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";

interface RunRow {
  id: string;
  started_at: string | null;
  completed_at: string | null;
  user_name: string;
  user_email: string;
  user_id: string;
  filename: string;
  status: string; // queued | running | completed | failed
  high_count: number | null;
  mid_count: number | null;
  low_count: number | null;
  llm_calls: number | null;
  tokens_input: number | null;
  tokens_output: number | null;
  error_message: string | null;
  // 版本号 / 模式 / 评分 — 同步主页历史列表角标
  version_number?: number | null;
  verification_report?: boolean | null;
  score?: number | null;
  grade?: string | null;
}

interface Stats {
  total: number;
  p50: number;
  p95: number;
  p99: number;
  failRate: number;
  providers: Array<{ name: string; tIn: number; tOut: number }>;
}

interface StatusCounts {
  all: number;
  completed: number;
  running: number;
  queued: number;
  failed: number;
}

interface ListResp {
  items: RunRow[];
  page: number;
  pageSize: number;
  total: number;
  counts: StatusCounts;
}

interface UsersResp {
  users: Array<{ id: string; name: string }>;
}

const STATUS_LBL: Record<string, string> = {
  completed: "完成",
  running: "进行中",
  queued: "排队",
  failed: "失败",
};

const Ico = ({ d, size = 14 }: { d: string; size?: number }) => (
  <svg
    className="icn"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    dangerouslySetInnerHTML={{ __html: d }}
  />
);
const I = {
  detail: <Ico d='<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>' />,
};

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const today = new Date();
  const isToday = d.toDateString() === today.toDateString();
  const yest = new Date(today.getTime() - 86_400_000);
  const isYest = d.toDateString() === yest.toDateString();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  if (isToday) return `${hh}:${mm}:${ss}`;
  if (isYest) return `昨天 ${hh}:${mm}`;
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`;
}

function fmtDuration(start: string | null, end: string | null): string {
  if (!start || !end) return "—";
  const ms = new Date(end).getTime() - new Date(start).getTime();
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function fmtTokenK(n: number | null): string {
  if (n == null) return "0";
  if (n < 1000) return String(n);
  return `${(n / 1000).toFixed(1)}k`;
}

interface Props {
  initial: RunRow[];
  initialTotal: number;
  initialCounts: StatusCounts;
}

export function RunLogsTable({ initial, initialTotal, initialCounts }: Props) {
  const { data: stats } = useSWR<Stats>(
    "/api/admin/runlogs/stats",
    swrFetcher,
    { revalidateOnFocus: false, dedupingInterval: 60_000 },
  );
  const { data: usersData } = useSWR<UsersResp>(
    "/api/admin/users",
    swrFetcher,
    { revalidateOnFocus: false, dedupingInterval: 60_000 },
  );
  const [statsOpen, setStatsOpen] = React.useState(true);
  const [statusFilter, setStatusFilter] = React.useState<"all" | string>("all");
  const [userFilter, setUserFilter] = React.useState<string>("all");
  const [q, setQ] = React.useState("");
  const [qDebounced, setQDebounced] = React.useState("");
  const [page, setPage] = React.useState(1);

  React.useEffect(() => {
    const t = setTimeout(() => setQDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  React.useEffect(() => {
    setPage(1);
  }, [statusFilter, userFilter, qDebounced]);

  const qs = new URLSearchParams();
  if (statusFilter !== "all") qs.set("status", statusFilter);
  if (userFilter !== "all") qs.set("user", userFilter);
  if (qDebounced) qs.set("q", qDebounced);
  qs.set("pageSize", "20");
  qs.set("page", String(page));

  const isInitial =
    statusFilter === "all" && userFilter === "all" && !qDebounced && page === 1;

  const { data: listData } = useSWR<ListResp>(
    isInitial ? null : `/api/admin/runlogs?${qs.toString()}`,
    swrFetcher,
    { revalidateOnFocus: false },
  );

  const rows = isInitial ? initial : (listData?.items ?? initial);
  const total = isInitial ? initialTotal : (listData?.total ?? initialTotal);
  const counts = isInitial ? initialCounts : (listData?.counts ?? initialCounts);
  const pageSize = listData?.pageSize ?? 20;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const userOptions = React.useMemo(() => {
    return (usersData?.users ?? []).map((u) => ({ id: u.id, name: u.name }));
  }, [usersData]);

  const exportHref = `/api/admin/runlogs/export?${qs.toString()}`;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>STUDIO · 运行日志</span>
          </div>
          <h1 className="page-title at-h2" style={{ fontFamily: "var(--font-display)", marginTop: 4 }}>运行日志</h1>
          <p className="page-sub" style={{ color: "var(--ink-3)", fontFamily: "var(--font-mono)", fontSize: 11.5 }}>所有检测记录 · 排查失败 · 追踪异常 · 分析趋势</p>
        </div>
        <div className="flex gap8">
          <a className="at-btn btn" href={exportHref}>
            导出 CSV
          </a>
        </div>
      </div>

      {/* 30 天统计 collapsible */}
      <div className={`collapsible ${statsOpen ? "open" : "closed"}`} style={{ marginBottom: 14 }}>
        <div className="head" onClick={() => setStatsOpen((o) => !o)} style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", userSelect: "none" }}>
          <h4 style={{ margin: 0, fontFamily: "var(--font-display)", fontWeight: 400, fontSize: 18 }}>近 30 天统计</h4>
          <span className="chev mono" style={{ fontFamily: "var(--font-mono)", color: "var(--terra)", fontSize: 16, transition: "transform 200ms", transform: statsOpen ? "rotate(90deg)" : "rotate(0deg)" }}>›</span>
          <span className="sub" style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, color: "var(--ink-3)", marginLeft: 6 }}>
            {stats
              ? `${stats.total.toLocaleString()} 次检测 · P95 ${(stats.p95 / 1000).toFixed(1)}s · 失败率 ${stats.failRate.toFixed(1)}%`
              : "加载中…"}
          </span>
        </div>
        {statsOpen && (
          <div className="body" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 6 }}>

            {/* 卡 1 · 检测总量 + 完成/失败 拆分 */}
            <div className="mini-card at-card" style={{ padding: "16px 18px" }}>
              <div className="at-card-eyebrow">近 30 天检测量</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 12 }}>
                <span style={{ fontFamily: "var(--font-display)", fontSize: 36, lineHeight: 1, color: "var(--terra)" }}>
                  {stats ? stats.total.toLocaleString() : "—"}
                </span>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-3)" }}>次</span>
              </div>
              {stats && stats.total > 0 && (
                <>
                  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 14, fontSize: 11.5 }}>
                    <span style={{ color: "var(--ink-3)" }}>完成</span>
                    <span style={{ fontFamily: "var(--font-mono)", color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>
                      {(100 - stats.failRate).toFixed(1)}%
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 4, fontSize: 11.5 }}>
                    <span style={{ color: "var(--ink-3)" }}>失败</span>
                    <span style={{ fontFamily: "var(--font-mono)", color: stats.failRate > 10 ? "var(--terra)" : "var(--ink)", fontVariantNumeric: "tabular-nums" }}>
                      {stats.failRate.toFixed(1)}%
                    </span>
                  </div>
                </>
              )}
              <div style={{ marginTop: 10, fontSize: 10.5, color: "var(--ink-4)", fontFamily: "var(--font-mono)", letterSpacing: "0.04em" }}>
                所有检测请求 · 含失败
              </div>
            </div>

            {/* 卡 2 · 检测耗时 (用 "一半 / 多数 / 最长" 替代 P50/P95/P99 黑话) */}
            <div className="mini-card at-card" style={{ padding: "16px 18px" }}>
              <div className="at-card-eyebrow">单次检测耗时</div>
              {[
                ["一半在此内", stats ? (stats.p50 / 1000).toFixed(1) : "—", "中位数"],
                ["95% 在此内", stats ? (stats.p95 / 1000).toFixed(1) : "—", "多数情况"],
                ["最长", stats ? (stats.p99 / 1000).toFixed(1) : "—", "长文档"],
              ].map(([label, v, hint]) => (
                <div key={label} style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 10 }}>
                  <span style={{ fontSize: 10.5, color: "var(--ink-3)", flex: 1, lineHeight: 1.3 }}>
                    {label}
                    <span style={{ marginLeft: 6, color: "var(--ink-4)", fontSize: 9.5 }}>{hint}</span>
                  </span>
                  <span style={{ fontFamily: "var(--font-display)", fontSize: 22, lineHeight: 1, color: "var(--terra)" }}>{v}</span>
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-3)" }}>秒</span>
                </div>
              ))}
            </div>

            {/* 卡 3 · AI 用量 (去掉 "all" 占位 + 输入/输出 数字直显) */}
            <div className="mini-card at-card" style={{ padding: "16px 18px" }}>
              <div className="at-card-eyebrow">AI 用量 · 30 天</div>
              {!stats ? (
                <div style={{ fontSize: 11.5, color: "var(--ink-3)", marginTop: 8 }}>加载中…</div>
              ) : stats.providers.length === 0 ? (
                <div style={{ fontSize: 11.5, color: "var(--ink-3)", marginTop: 8 }}>近 30 天没有 AI 调用记录</div>
              ) : (() => {
                const tIn = stats.providers.reduce((s, p) => s + p.tIn, 0);
                const tOut = stats.providers.reduce((s, p) => s + p.tOut, 0);
                const tot = tIn + tOut;
                const inPct = tot > 0 ? (tIn / tot) * 100 : 0;
                const fmt = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
                return (
                  <>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 12 }}>
                      <span style={{ fontFamily: "var(--font-display)", fontSize: 28, lineHeight: 1, color: "var(--terra)" }}>{fmt(tot)}</span>
                      <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-3)" }}>tokens 合计</span>
                    </div>
                    <div style={{ marginTop: 10, height: 6, borderRadius: 99, overflow: "hidden", background: "var(--paper-3)", display: "flex" }}>
                      <span style={{ width: `${inPct}%`, height: "100%", background: "var(--terra)" }} />
                      <span style={{ width: `${100 - inPct}%`, height: "100%", background: "var(--ink-4)" }} />
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 10.5, fontFamily: "var(--font-mono)", color: "var(--ink-3)" }}>
                      <span><span style={{ color: "var(--terra)" }}>■</span> 输入 {fmt(tIn)}</span>
                      <span><span style={{ color: "var(--ink-4)" }}>■</span> 输出 {fmt(tOut)}</span>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        )}
      </div>

      {/* filter bar */}
      <div className="filter-bar" style={{ marginTop: 12 }}>
        <input
          className="at-input input search"
          style={{
            borderRadius: "999px",
            padding: "7px 18px 7px 38px",          /* 左侧 38px → 给 14px 放大镜留位 + 12px 起点 + 12px 间距, 不再贴字 */
            backgroundPosition: "14px center",     /* 配合 pill 圆角, 图标稍内移 */
          }}
          placeholder="按 文件名 / 用户 / 检测 ID 搜索"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <span style={{ width: 1, height: 18, background: "var(--line)" }} />
        <select className="select" value={userFilter} onChange={(e) => setUserFilter(e.target.value)}>
          <option value="all">全部用户</option>
          {userOptions.map((u) => (
            <option key={u.id} value={u.id}>{u.name}</option>
          ))}
        </select>
        <span className="muted" style={{ fontSize: 11.5, marginLeft: 8 }}>状态</span>
        <div className="chip-row">
          {[
            ["all", "全部", counts.all],
            ["completed", "完成", counts.completed],
            ["running", "进行中", counts.running],
            ["queued", "排队", counts.queued],
            ["failed", "失败", counts.failed],
          ].map(([k, l, n]) => (
            <button
              key={k}
              type="button"
              className={`chip ${statusFilter === k ? "on" : ""}`}
              onClick={() => setStatusFilter(k as string)}
            >
              {l}<span className="n tnum">{n}</span>
            </button>
          ))}
        </div>
        <span className="spacer" />
        <span className="muted" style={{ fontSize: 11.5 }}>{rows.length} / {total}</span>
      </div>

      {/* table */}
      <div className="at-card table-wrap" style={{ padding: 0, overflow: "hidden" }}>
        <table className="at-tbl tbl">
          <thead>
            <tr>
              <th style={{ width: "12%" }} className="sortable sorted">时间<span className="s">↓</span></th>
              <th style={{ width: "14%" }}>用户</th>
              <th style={{ width: "30%" }}>文件</th>
              <th style={{ width: "9%" }}>状态</th>
              <th style={{ width: "12%" }}>高 / 中 / 低</th>
              <th style={{ width: "8%" }}>耗时</th>
              <th style={{ width: "12%" }}>AI 调用 · tokens</th>
              <th style={{ width: "3%", textAlign: "right" }}> </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <RunRowView key={r.id} run={r} />
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} style={{ textAlign: "center", color: "var(--ink-3)", padding: "32px 8px" }}>
                  没有符合筛选条件的检测记录。
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <div className="tbl-foot">
          <span>
            共 <b className="tnum">{total}</b> 条 · 失败{" "}
            <b className="tnum" style={{ color: "var(--terra)" }}>{counts.failed}</b>
          </span>
          <span className="right">
            <button
              className="pg x"
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              ‹
            </button>
            <button className="pg on" type="button">{page}</button>
            <button
              className="pg x"
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              ›
            </button>
          </span>
        </div>
      </div>

      <div className="muted" style={{ fontSize: 11.5, marginTop: 14, lineHeight: 1.7 }}>
        · 点击任意行查看检测详情和 AI 通话记录。<br />
        · 失败行已经按检测项自检阶段定位错误,详情页可看到完整 AI 通话记录。<br />
        · 「导出 CSV」按当前筛选条件从服务端导出(最多 5000 条)。
      </div>
    </div>
  );
}

function RunRowView({ run }: { run: RunRow }) {
  const isFailed = run.status === "failed";
  return (
    <tr className={isFailed ? "failed" : ""} style={{ cursor: "pointer" }}>
      <td>
        <div className="mono-cell">{fmtTime(run.started_at)}</div>
        <div className="muted-2 mono" style={{ fontSize: 10.5 }}>{run.id.slice(0, 8)}</div>
      </td>
      <td>
        <Link href={`/admin/users/${run.user_id}`} style={{ color: "inherit" }} onClick={(e) => e.stopPropagation()}>
          <div style={{ fontSize: 12.5, color: "var(--ink)" }}>{run.user_name}</div>
          <div className="muted-2 mono" style={{ fontSize: 10.5 }}>{run.user_email}</div>
        </Link>
      </td>
      <td>
        <div className="fname">
          <span className="ic">DOC</span>
          <span className="nm" title={run.filename}>
            {run.filename}
            {isFailed && run.error_message && (
              <small style={{ color: "var(--terra)", display: "block", marginTop: 2, fontFamily: "var(--font-mono)", fontSize: 10.5 }}>{run.error_message}</small>
            )}
          </span>
        </div>
      </td>
      <td>
        <StatusBadge s={run.status} />
      </td>
      <td>
        <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
          <Sev3 h={run.high_count} m={run.mid_count} l={run.low_count} />
          {/* 版本号 chip: 仅 v2+ 显示 */}
          {run.version_number != null && run.version_number > 1 && (
            <span
              className="mono"
              style={{
                fontSize: 10,
                padding: "1px 5px",
                borderRadius: 3,
                border: "1px solid var(--line)",
                color: "var(--ink-3)",
                letterSpacing: 0,
                lineHeight: 1.6,
              }}
            >
              v{run.version_number}
            </span>
          )}
          {/* 模式 badge: 仅修订验证显示 */}
          {run.verification_report && (
            <span className="at-tag at-tag-ok" style={{ fontSize: 10, padding: "1px 5px" }}>
              修订验证
            </span>
          )}
          {/* 评分 chip: grade + score */}
          {run.grade && run.score != null && (
            <span
              className={`at-tag ${
                run.grade === "A" ? "at-tag-ok"
                : run.grade === "B" ? "at-tag-accent"
                : run.grade === "C" ? "at-tag-mid"
                : "at-tag-fail"
              }`}
              style={{ fontSize: 10, padding: "1px 5px", letterSpacing: 0 }}
            >
              {run.grade} · {run.score}
            </span>
          )}
        </div>
      </td>
      <td>
        <span className="numcell">{fmtDuration(run.started_at, run.completed_at)}</span>
      </td>
      <td>
        <span className="numcell">
          {run.llm_calls && run.llm_calls > 0 ? (
            <>
              {run.llm_calls}<span className="sub">×</span> · {fmtTokenK(run.tokens_input)}
              <span className="sub">in</span> · {fmtTokenK(run.tokens_output)}<span className="sub">out</span>
            </>
          ) : (
            <span className="muted-2">—</span>
          )}
        </span>
      </td>
      <td>
        <div className="row-acts">
          <Link href={`/admin/runlogs/${run.id}`} className="ic" title="查看详情" onClick={(e) => e.stopPropagation()}>
            {I.detail}
          </Link>
        </div>
      </td>
    </tr>
  );
}

function Sev3({ h, m, l }: { h: number | null; m: number | null; l: number | null }) {
  if (h == null && m == null && l == null) return <span className="muted-2 mono">—</span>;
  return (
    <span className="sev3">
      <span className={`s h ${(h ?? 0) === 0 ? "zero" : ""}`}>{h ?? 0}</span>
      <span className={`s m ${(m ?? 0) === 0 ? "zero" : ""}`}>{m ?? 0}</span>
      <span className={`s l ${(l ?? 0) === 0 ? "zero" : ""}`}>{l ?? 0}</span>
    </span>
  );
}

function StatusBadge({ s }: { s: string }) {
  const cls = s === "completed" ? "ok" : s === "running" ? "run" : s === "queued" ? "queue" : "fail";
  const atCls = s === "completed" ? "at-tag-ok" : s === "failed" ? "at-tag-fail" : "at-tag-q";
  return (
    <span className={`badge ${cls} at-tag ${atCls}`}>
      <span className="d" />
      {STATUS_LBL[s] ?? s}
    </span>
  );
}
