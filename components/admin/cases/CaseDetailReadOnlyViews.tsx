import Link from "next/link";
import type { CaseData, Outcome, SimpleUser } from "./caseDetailTypes";
import { OUTCOME_COLOR, OUTCOME_LABEL, relativeTime } from "./caseDetailModel";

export function ArchivedCaseBanner({
  archivedAt,
  onRestore,
}: {
  archivedAt: string | null;
  onRestore: () => void;
}) {
  if (!archivedAt) return null;

  return (
    <div
      className="banner"
      style={{
        marginBottom: 12,
        background: "oklch(0.75 0.12 55 / 0.15)",
        border: "1px solid oklch(0.75 0.12 55 / 0.5)",
        color: "oklch(0.55 0.12 55)",
        borderRadius: "var(--r)",
        padding: "10px 14px",
        display: "flex",
        alignItems: "center",
        gap: 10,
        fontSize: 13,
      }}
    >
      <span style={{ flex: 1 }}>
        此案例已归档（归档时间：{relativeTime(archivedAt)}）· 6 个月未访问自动归档
      </span>
      <button type="button" className="btn" onClick={onRestore} style={{ flexShrink: 0 }}>
        恢复
      </button>
    </div>
  );
}

export function OwnerPicker({
  owner,
  ownerCandidates,
  open,
  onSelect,
}: {
  owner: SimpleUser | null;
  ownerCandidates: SimpleUser[];
  open: boolean;
  onSelect: (userId: string | null) => void;
}) {
  if (!open) return null;

  return (
    <div
      style={{
        marginTop: 6,
        background: "var(--panel)",
        border: "1px solid var(--line)",
        borderRadius: "var(--r)",
        boxShadow: "var(--shadow-pop)",
        padding: "6px 0",
        minWidth: 200,
        maxHeight: 220,
        overflowY: "auto",
        zIndex: 50,
        position: "relative",
      }}
    >
      <button
        type="button"
        onClick={() => onSelect(null)}
        style={{
          display: "block",
          width: "100%",
          textAlign: "left",
          padding: "6px 14px",
          fontSize: 12.5,
          background: "none",
          border: "none",
          cursor: "pointer",
          color: "var(--ink-3)",
        }}
      >
        - 清除负责人
      </button>
      {ownerCandidates.map((user) => (
        <button
          key={user.id}
          type="button"
          onClick={() => onSelect(user.id)}
          style={{
            display: "block",
            width: "100%",
            textAlign: "left",
            padding: "6px 14px",
            fontSize: 12.5,
            background: owner?.id === user.id ? "var(--panel-2)" : "none",
            border: "none",
            cursor: "pointer",
            color: "var(--ink)",
          }}
        >
          {user.name}
          {user.email && <span className="muted-2" style={{ marginLeft: 6, fontSize: 11 }}>{user.email}</span>}
        </button>
      ))}
    </div>
  );
}

export function OutcomeChip({ outcome }: { outcome: Outcome }) {
  return (
    <span
      style={{
        display: "inline-block",
        padding: "2px 8px",
        fontSize: 11,
        fontWeight: 500,
        borderRadius: "var(--r)",
        color: OUTCOME_COLOR[outcome],
        border: `1px solid ${OUTCOME_COLOR[outcome]}`,
      }}
    >
      {OUTCOME_LABEL[outcome]}
    </span>
  );
}

export function RunSummary({ run }: { run: NonNullable<CaseData["requirement_run"]> }) {
  return (
    <div>
      <div className="muted" style={{ fontSize: 11.5, marginBottom: 6 }}>
        来自检测记录 <code className="mono" style={{ fontSize: 11 }}>{run.id.slice(0, 12)}</code> · 状态 {run.status}
        {run.completed_at && <> · 完成时间 {run.completed_at.slice(0, 16).replace("T", " ")}</>}
      </div>
      {run.project_name && (
        <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 6 }}>
          {run.project_name}
        </div>
      )}
      {run.file && (
        <div className="muted-2" style={{ fontSize: 11.5, marginBottom: 8 }}>
          文件:{run.file.filename} · {run.file.uploaded_at.slice(0, 10)}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <SevPill label="高" n={run.high_count ?? 0} color="var(--high)" />
        <SevPill label="中" n={run.mid_count ?? 0} color="var(--warn)" />
        <SevPill label="低" n={run.low_count ?? 0} color="var(--ink-3)" />
        <SevPill label="共" n={run.total_issues ?? 0} color="var(--ink-2)" />
      </div>
      <Link
        href={`/detect/${run.id}`}
        style={{
          fontSize: 12,
          color: "var(--accent-strong)",
          textDecoration: "none",
        }}
      >
        → 查看完整检测报告
      </Link>
    </div>
  );
}

function SevPill({ label, n, color }: { label: string; n: number; color: string }) {
  return (
    <span
      style={{
        display: "inline-flex",
        gap: 4,
        alignItems: "baseline",
        padding: "3px 10px",
        fontSize: 11,
        borderRadius: "var(--r)",
        background: "var(--panel-2)",
        color: "var(--ink-3)",
      }}
    >
      {label}
      <b className="mono tnum" style={{ color, fontSize: 12 }}>{n}</b>
    </span>
  );
}

export function SolutionView({ sol }: { sol: NonNullable<CaseData["solution"]> }) {
  return (
    <div>
      <div className="muted-2" style={{ fontSize: 11.5, marginBottom: 8 }}>
        {sol.source} · 创建时间 {sol.created_at.slice(0, 10)}
        {sol.file && <> · 文件 {sol.file.filename}</>}
      </div>
      {sol.body ? (
        <pre
          style={{
            margin: 0,
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
            fontFamily: "var(--font-sans)",
            fontSize: 12.5,
            color: "var(--ink)",
            lineHeight: 1.6,
            maxHeight: 400,
            overflowY: "auto",
          }}
        >
          {sol.body}
        </pre>
      ) : (
        <div className="muted" style={{ fontSize: 12 }}>
          (配对上传的方案,docx 正文尚未抽取)
        </div>
      )}
    </div>
  );
}
