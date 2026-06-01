"use client";

import * as React from "react";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";
import {
  buildRunLogsExportHref,
  buildRunLogsPagination,
  buildRunLogsQueryString,
  isRunLogsInitialRequest,
} from "./runLogsTableModel";
import {
  RunLogsDataTable,
  RunLogsFilterBar,
  RunLogsFootnote,
  RunLogsPageHead,
  RunLogsStatsPanel,
} from "./RunLogsTableParts";
import type {
  RunLogsCounts,
  RunLogsListResp,
  RunLogsRow,
  RunLogsStatsData,
  RunLogsUsersResp,
} from "./runLogsTableTypes";

interface Props {
  initial: RunLogsRow[];
  initialTotal: number;
  initialCounts: RunLogsCounts;
}

export function RunLogsTable({ initial, initialTotal, initialCounts }: Props) {
  const { data: stats } = useSWR<RunLogsStatsData>(
    "/api/admin/runlogs/stats",
    swrFetcher,
    { revalidateOnFocus: false, dedupingInterval: 60_000 },
  );
  const { data: usersData } = useSWR<RunLogsUsersResp>(
    "/api/admin/users",
    swrFetcher,
    { revalidateOnFocus: false, dedupingInterval: 60_000 },
  );

  const [statsOpen, setStatsOpen] = React.useState(true);
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [userFilter, setUserFilter] = React.useState("all");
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

  const queryString = buildRunLogsQueryString({ statusFilter, userFilter, qDebounced, page });
  const isInitial = isRunLogsInitialRequest({ statusFilter, userFilter, qDebounced, page });
  const { data: listData } = useSWR<RunLogsListResp>(
    isInitial ? null : `/api/admin/runlogs?${queryString}`,
    swrFetcher,
    { revalidateOnFocus: false },
  );

  const rows = isInitial ? initial : (listData?.items ?? initial);
  const total = isInitial ? initialTotal : (listData?.total ?? initialTotal);
  const counts = isInitial ? initialCounts : (listData?.counts ?? initialCounts);
  const pageSize = listData?.pageSize ?? 20;
  const pagination = buildRunLogsPagination({ page, total, pageSize });
  const userOptions = React.useMemo(
    () => (usersData?.users ?? []).map((u) => ({ id: u.id, name: u.name })),
    [usersData],
  );
  const exportHref = buildRunLogsExportHref(queryString);

  return (
    <div className="page">
      <RunLogsPageHead exportHref={exportHref} />
      <RunLogsStatsPanel
        stats={stats}
        statsOpen={statsOpen}
        onToggle={() => setStatsOpen((open) => !open)}
      />
      <RunLogsFilterBar
        q={q}
        onQueryChange={setQ}
        userFilter={userFilter}
        onUserFilterChange={setUserFilter}
        userOptions={userOptions}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        counts={counts}
        rowsCount={rows.length}
        total={total}
      />
      <RunLogsDataTable
        rows={rows}
        total={total}
        counts={counts}
        page={page}
        canPrev={pagination.canPrev}
        canNext={pagination.canNext}
        onPrev={() => setPage(pagination.prevPage)}
        onNext={() => setPage(pagination.nextPage)}
      />
      <RunLogsFootnote />
    </div>
  );
}
