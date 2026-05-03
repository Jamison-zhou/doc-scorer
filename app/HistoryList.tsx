/**
 * HistoryList —— 首页下半"最近检测"列表(P4 W3,server component)
 *
 * 设计:数据密度优先(brief 数据 > 装饰),table 风格 + tabular-nums。
 * 空态:friendly 文案,不引导(因为 dropzone 就在上方)。
 * 已完成行点击 → 跳报告页;queued/running 点击 → 也跳(报告页处理 loading)。
 *
 * 数据 props 来自 page.tsx server-side fetch(直接 db,不绕 API),
 * 跨进程一致 + SSR 立刻渲染。
 */

import Link from "next/link";
import { SeverityBadge, StatusBadge } from "@/components/ui";

type Status = "queued" | "running" | "completed" | "failed";

export interface HistoryRun {
  runId: string;
  projectName: string;
  status: Status;
  uploadedAt: string; // ISO
  severity?: { high: number; mid: number; low: number };
  totalIssues?: number;
}

interface HistoryListProps {
  runs: HistoryRun[];
}

function formatRelative(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 60_000) return "刚刚";
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)} 分钟前`;
  if (ms < 86_400_000) return `${Math.floor(ms / 3_600_000)} 小时前`;
  if (ms < 30 * 86_400_000) return `${Math.floor(ms / 86_400_000)} 天前`;
  return new Date(iso).toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" });
}

export function HistoryList({ runs }: HistoryListProps) {
  if (runs.length === 0) {
    return (
      <div className="text-center py-12 border border-dashed border-rule rounded-lg bg-surface">
        <p className="text-sm text-ink-mute">暂无检测历史</p>
      </div>
    );
  }

  return (
    <div className="border border-rule rounded-lg bg-surface overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-surface-2 border-b border-rule">
          <tr className="text-left text-xs font-medium text-ink-soft tracking-wide uppercase">
            <th className="px-5 py-3">项目</th>
            <th className="px-5 py-3 w-32">状态</th>
            <th className="px-5 py-3 w-44">严重度</th>
            <th className="px-5 py-3 w-28 text-right">问题数</th>
            <th className="px-5 py-3 w-32 text-right">提交时间</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {runs.map((r) => (
            <tr
              key={r.runId}
              className="hover:bg-surface-2 transition-colors duration-150 ease-out-quart"
            >
              <td className="px-5 py-4">
                <Link
                  href={`/detect/${r.runId}`}
                  className="font-medium text-ink hover:text-ink-soft tracking-tight truncate block max-w-md"
                >
                  {r.projectName}
                </Link>
              </td>
              <td className="px-5 py-4">
                <StatusBadge status={r.status} />
              </td>
              <td className="px-5 py-4">
                {r.severity ? (
                  <div className="flex items-center gap-3">
                    <SeverityBadge level="high" count={r.severity.high} size="sm" />
                    <SeverityBadge level="mid" count={r.severity.mid} size="sm" />
                    <SeverityBadge level="low" count={r.severity.low} size="sm" />
                  </div>
                ) : (
                  <span className="text-xs text-ink-mute">—</span>
                )}
              </td>
              <td className="px-5 py-4 text-right font-mono text-ink-soft" data-tabular>
                {r.totalIssues !== undefined ? r.totalIssues : "—"}
              </td>
              <td className="px-5 py-4 text-right text-xs text-ink-mute" title={new Date(r.uploadedAt).toLocaleString("zh-CN")}>
                {formatRelative(r.uploadedAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
