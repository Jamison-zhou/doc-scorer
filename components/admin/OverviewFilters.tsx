"use client";

/**
 * OverviewFilters — /admin 概览页顶栏过滤器 (Client Component)
 *
 * 大区维度已删, 只保留 TimeRangePicker.
 * URL 参数变化会触发 Server Component 重新 fetch.
 */

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { TimeRangePicker, type TimeRangeValue, type RangePreset } from "./TimeRangePicker";
import { resolveDateRange } from "@/lib/platform/dateRange";

function parseRangeFromUrl(searchParams: ReturnType<typeof useSearchParams>): TimeRangeValue {
  const preset = (searchParams.get("range") ?? "month") as RangePreset;
  const validPresets: RangePreset[] = ["week", "month", "quarter", "year", "custom"];
  const p: RangePreset = validPresets.includes(preset) ? preset : "month";

  if (p === "custom") {
    const startStr = searchParams.get("start") ?? "";
    const endStr = searchParams.get("end") ?? "";
    const start = startStr ? new Date(startStr) : undefined;
    const end = endStr ? new Date(endStr) : undefined;
    return { preset: "custom", start, end };
  }

  const { start, end } = resolveDateRange(p);
  return { preset: p, start, end };
}

export function OverviewFilters() {
  const searchParams = useSearchParams();
  const [range, setRange] = React.useState<TimeRangeValue>(() => parseRangeFromUrl(searchParams));

  React.useEffect(() => {
    setRange(parseRangeFromUrl(searchParams));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams.toString()]);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <TimeRangePicker value={range} onChange={setRange} />
    </div>
  );
}
