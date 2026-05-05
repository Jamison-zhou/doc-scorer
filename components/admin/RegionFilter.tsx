"use client";

/**
 * RegionFilter — 大区选择器 (Client Component)
 *
 * - 拉 /api/admin/regions 获取大区列表 (SWR 带缓存)
 * - select: "全公司" + 各大区
 * - onChange 回调 + 同步 ?region=xxx 到 URL
 * - lockedTo: R2 region_pm 强制锁到自己的大区 (禁用 select)
 */

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";

export interface RegionFilterProps {
  /** 当前选中大区,空字符串 = 全公司 */
  value: string;
  onChange: (region: string) => void;
  /** R2 region_pm 强制锁到自己的 region (传入则禁用 select) */
  lockedTo?: string;
}

export function RegionFilter({ value, onChange, lockedTo }: RegionFilterProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data, isLoading } = useSWR<{ regions: string[] }>(
    "/api/admin/regions",
    swrFetcher,
    { revalidateOnFocus: false },
  );

  const regions = data?.regions ?? [];
  const isLocked = !!lockedTo;

  // lockedTo 变化时强制同步 value
  React.useEffect(() => {
    if (lockedTo && lockedTo !== value) {
      handleChange(lockedTo);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockedTo]);

  function handleChange(region: string) {
    onChange(region);
    // 同步 URL query param
    const qs = new URLSearchParams(searchParams.toString());
    if (region) {
      qs.set("region", region);
    } else {
      qs.delete("region");
    }
    router.replace(`?${qs.toString()}`, { scroll: false });
  }

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <label
        style={{
          fontSize: 12,
          color: "var(--ink-3)",
          whiteSpace: "nowrap",
        }}
      >
        大区
      </label>
      <select
        value={value}
        disabled={isLocked || isLoading}
        onChange={(e) => handleChange(e.target.value)}
        style={{
          fontSize: 12,
          height: 30,
          padding: "0 8px",
          border: "1px solid var(--line)",
          borderRadius: "var(--r-md)",
          background: isLocked ? "var(--hover)" : "var(--panel)",
          color: "var(--ink)",
          cursor: isLocked ? "not-allowed" : "pointer",
          minWidth: 100,
        }}
        title={isLocked ? `已锁定到: ${lockedTo}` : "选择大区"}
      >
        {!isLocked && <option value="">全公司</option>}
        {regions.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
        {/* 锁定模式下,若 lockedTo 不在列表中仍能显示 */}
        {isLocked && lockedTo && !regions.includes(lockedTo) && (
          <option value={lockedTo}>{lockedTo}</option>
        )}
      </select>
      {isLocked && (
        <span
          style={{
            fontSize: 11,
            color: "var(--ink-3)",
            background: "var(--hover)",
            padding: "2px 6px",
            borderRadius: "var(--r-sm)",
            border: "1px solid var(--line)",
          }}
        >
          已锁定
        </span>
      )}
    </div>
  );
}
