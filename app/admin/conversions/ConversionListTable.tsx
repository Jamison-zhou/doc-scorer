import Link from "next/link";
import type { ReactNode } from "react";
import {
  formatConversionDate,
  getConversionElapsedSeconds,
  getConversionStatusMeta,
} from "./conversionListModel";
import type { ConversionListItem } from "./conversionListTypes";

interface ConversionListTableProps {
  items: ConversionListItem[];
}

export function ConversionListTable({ items }: ConversionListTableProps) {
  return (
    <div className="at-card" style={{ padding: 0, overflow: "hidden" }}>
      <table className="ds-table" style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr style={{ borderBottom: "1px solid var(--line)" }}>
            <Th>项目 / 文件</Th>
            <Th>状态</Th>
            <Th>触发人</Th>
            <Th>创建时间</Th>
            <Th>耗时</Th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <ConversionListRow key={item.id} item={item} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ConversionListRow({ item }: { item: ConversionListItem }) {
  const elapsed = getConversionElapsedSeconds(item.created_at, item.completed_at);

  return (
    <tr style={{ borderBottom: "1px solid var(--line-soft, var(--line))" }}>
      <Td>
        <Link
          href={`/admin/conversions/${item.id}`}
          style={{ color: "var(--ink)", textDecoration: "none", fontWeight: 500 }}
        >
          {item.run?.project_name ?? "(未识别项目)"}
        </Link>
        <div className="mono" style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 3 }}>
          {item.run?.file?.filename ?? "(文件已删除)"}
        </div>
      </Td>
      <Td>
        <StatusBadge status={item.status} error={item.error_message} />
      </Td>
      <Td>
        <div style={{ fontSize: 13 }}>{item.user?.name ?? "-"}</div>
        <div className="mono" style={{ fontSize: 11, color: "var(--ink-3)" }}>
          {item.user?.email ?? ""}
        </div>
      </Td>
      <Td>
        <span className="mono" style={{ fontSize: 12 }}>
          {formatConversionDate(item.created_at)}
        </span>
      </Td>
      <Td>
        {elapsed != null ? (
          <span className="mono tnum" style={{ fontSize: 12 }}>
            {elapsed}s
          </span>
        ) : (
          <span style={{ color: "var(--ink-3)" }}>—</span>
        )}
      </Td>
    </tr>
  );
}

function Th({ children }: { children: ReactNode }) {
  return (
    <th
      style={{
        padding: "10px 14px",
        textAlign: "left",
        fontFamily: "var(--font-mono)",
        fontSize: 10.5,
        letterSpacing: "0.12em",
        textTransform: "uppercase",
        color: "var(--ink-3)",
        fontWeight: 600,
      }}
    >
      {children}
    </th>
  );
}

function Td({ children }: { children: ReactNode }) {
  return (
    <td style={{ padding: "12px 14px", verticalAlign: "top", fontSize: 13 }}>{children}</td>
  );
}

function StatusBadge({ status, error }: { status: string; error: string | null }) {
  const meta = getConversionStatusMeta(status);

  return (
    <span
      title={error ?? undefined}
      style={{
        padding: "2px 8px",
        fontSize: 11,
        borderRadius: 999,
        background: meta.bg,
        color: meta.fg,
        fontFamily: "var(--font-mono)",
      }}
    >
      {meta.label}
    </span>
  );
}
