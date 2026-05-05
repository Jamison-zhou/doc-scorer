"use client";

/**
 * OverviewFilters — /admin 概览页顶栏过滤器 (Client Component)
 *
 * 把 RegionFilter + TimeRangePicker 组合到一起。
 * URL 参数变化会触发 Server Component 重新 fetch。
 */

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { RegionFilter } from "./RegionFilter";
import { TimeRangePicker, type TimeRangeValue, type RangePreset } from "./TimeRangePicker";
import { resolveDateRange } from "@/lib/platform/dateRange";

interface Props {
  /** R2 region_pm 锁定大区 */
  lockedRegion?: string;
}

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

export function OverviewFilters({ lockedRegion }: Props) {
  const searchParams = useSearchParams();

  const initRegion = lockedRegion ?? (searchParams.get("region") ?? "");
  const [region, setRegion] = React.useState(initRegion);
  const [range, setRange] = React.useState<TimeRangeValue>(() => parseRangeFromUrl(searchParams));

  // searchParams 变化时 (例如浏览器前进/后退) 同步 state
  React.useEffect(() => {
    setRange(parseRangeFromUrl(searchParams));
    if (!lockedRegion) {
      setRegion(searchParams.get("region") ?? "");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams.toString()]);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <RegionFilter
        value={region}
        onChange={setRegion}
        lockedTo={lockedRegion}
      />
      <TimeRangePicker
        value={range}
        onChange={setRange}
      />
    </div>
  );
}
