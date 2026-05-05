"use client";

/**
 * TimeRangePicker — 时间范围选择器 (Client Component)
 *
 * 5 个预设按钮: 本周 / 本月 / 本季度 / 本年 / 自定义
 * 自定义时显示日期输入框 (start / end)
 * 同步 URL: ?range=month 或 ?range=custom&start=2026-05-01&end=2026-05-31
 */

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { type RangePreset, RANGE_PRESET_LABEL, resolveDateRange } from "@/lib/platform/dateRange";

export type { RangePreset };

export interface TimeRangeValue {
  preset: RangePreset;
  start?: Date;
  end?: Date;
}

export interface TimeRangePickerProps {
  value: TimeRangeValue;
  onChange: (range: TimeRangeValue) => void;
}

const PRESETS: RangePreset[] = ["week", "month", "quarter", "year", "custom"];

/** 把 Date 格式化成 yyyy-MM-dd (本地用于 input[type=date]) */
function toDateInput(d?: Date): string {
  if (!d) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** 把 input[type=date] 的 yyyy-MM-dd 字符串转 Date (当地时区 00:00) */
function fromDateInput(s: string): Date | undefined {
  if (!s) return undefined;
  const [y, m, d] = s.split("-").map(Number);
  if (!y || !m || !d) return undefined;
  return new Date(y, m - 1, d);
}

export function TimeRangePicker({ value, onChange }: TimeRangePickerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // 自定义模式的临时输入状态 (显示在 input 里)
  const [customStartStr, setCustomStartStr] = React.useState<string>(
    value.preset === "custom" && value.start ? toDateInput(value.start) : "",
  );
  const [customEndStr, setCustomEndStr] = React.useState<string>(
    value.preset === "custom" && value.end ? toDateInput(value.end) : "",
  );

  function applyPreset(preset: RangePreset) {
    if (preset === "custom") {
      // 切换到自定义时先不触发 onChange,等用户填日期
      const qs = new URLSearchParams(searchParams.toString());
      qs.set("range", "custom");
      qs.delete("start");
      qs.delete("end");
      router.replace(`?${qs.toString()}`, { scroll: false });
      onChange({ preset: "custom", start: undefined, end: undefined });
      return;
    }

    const { start, end } = resolveDateRange(preset);
    const qs = new URLSearchParams(searchParams.toString());
    qs.set("range", preset);
    qs.delete("start");
    qs.delete("end");
    router.replace(`?${qs.toString()}`, { scroll: false });
    onChange({ preset, start, end });
  }

  function applyCustomRange() {
    const start = fromDateInput(customStartStr);
    const end = fromDateInput(customEndStr);
    if (!start || !end) return;

    const qs = new URLSearchParams(searchParams.toString());
    qs.set("range", "custom");
    qs.set("start", customStartStr);
    qs.set("end", customEndStr);
    router.replace(`?${qs.toString()}`, { scroll: false });
    onChange({ preset: "custom", start, end });
  }

  const isCustom = value.preset === "custom";

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
      {/* 预设按钮组 */}
      <div
        style={{
          display: "flex",
          border: "1px solid var(--line)",
          borderRadius: "var(--r-md)",
          overflow: "hidden",
        }}
      >
        {PRESETS.map((p) => {
          const active = value.preset === p;
          return (
            <button
              key={p}
              type="button"
              onClick={() => applyPreset(p)}
              style={{
                fontSize: 12,
                padding: "4px 10px",
                height: 30,
                border: "none",
                borderRight: p !== "custom" ? "1px solid var(--line)" : "none",
                background: active ? "var(--brand)" : "var(--panel)",
                color: active ? "#fff" : "var(--ink)",
                cursor: "pointer",
                whiteSpace: "nowrap",
                fontWeight: active ? 500 : 400,
              }}
            >
              {RANGE_PRESET_LABEL[p]}
            </button>
          );
        })}
      </div>

      {/* 自定义日期输入 */}
      {isCustom && (
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <input
            type="date"
            value={customStartStr}
            onChange={(e) => setCustomStartStr(e.target.value)}
            style={inputStyle}
          />
          <span style={{ fontSize: 12, color: "var(--ink-3)" }}>至</span>
          <input
            type="date"
            value={customEndStr}
            onChange={(e) => setCustomEndStr(e.target.value)}
            style={inputStyle}
          />
          <button
            type="button"
            onClick={applyCustomRange}
            disabled={!customStartStr || !customEndStr}
            style={{
              fontSize: 12,
              height: 30,
              padding: "0 10px",
              border: "1px solid var(--brand)",
              borderRadius: "var(--r-md)",
              background: "var(--brand)",
              color: "#fff",
              cursor: customStartStr && customEndStr ? "pointer" : "not-allowed",
              opacity: customStartStr && customEndStr ? 1 : 0.5,
            }}
          >
            确定
          </button>
        </div>
      )}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  fontSize: 12,
  height: 30,
  padding: "0 8px",
  border: "1px solid var(--line)",
  borderRadius: "var(--r-md)",
  background: "var(--panel)",
  color: "var(--ink)",
  cursor: "pointer",
};
