import { resolveDateRange, type RangePreset } from "@/lib/platform/dateRange";

export interface AdminHomeDailyCount {
  day: string;
  count: number;
}

export type AdminHomeSearchParams = Record<string, string | string[] | undefined>;

export type AdminHomeAiStatus = {
  kind: "ok" | "warn" | "bad";
  line: string;
};

type AdminHomeActiveLlm = {
  name: string;
  api_protocol: string;
  model: string;
} | null;

type AdminHomeLastLlmCall = {
  called_at: Date;
  error: string | null;
} | null;

const VALID_PRESETS: RangePreset[] = ["week", "month", "quarter", "year", "custom"];

export function resolveAdminHomeWindow(params: AdminHomeSearchParams): {
  monthStart: Date;
  monthEnd: Date;
  prevMonthStart: Date;
  prevMonthEnd: Date;
  monthLabel: string;
  daysInMonth: number;
  year: number;
  month: number;
  preset: RangePreset;
} {
  const rawPreset = (Array.isArray(params.range) ? params.range[0] : params.range) ?? "month";
  const preset: RangePreset = VALID_PRESETS.includes(rawPreset as RangePreset)
    ? (rawPreset as RangePreset)
    : "month";

  let monthStart: Date;
  let monthEnd: Date;

  if (preset === "custom") {
    const startStr = (Array.isArray(params.start) ? params.start[0] : params.start) ?? "";
    const endStr = (Array.isArray(params.end) ? params.end[0] : params.end) ?? "";
    monthStart = startStr ? new Date(startStr) : resolveDateRange("month").start;
    monthEnd = endStr ? new Date(endStr) : new Date();
  } else {
    const resolved = resolveDateRange(preset);
    monthStart = resolved.start;
    monthEnd = resolved.end;
  }

  const windowMs = monthEnd.getTime() - monthStart.getTime();
  const prevMonthStart = new Date(monthStart.getTime() - windowMs);
  const prevMonthEnd = monthStart;

  const shView = new Date(monthStart.getTime() + 8 * 60 * 60 * 1000);
  const year = shView.getUTCFullYear();
  const month0 = shView.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
  const month = month0 + 1;
  const monthLabel = `${year}-${String(month).padStart(2, "0")}`;

  return { monthStart, monthEnd, prevMonthStart, prevMonthEnd, monthLabel, daysInMonth, year, month, preset };
}

export function buildAdminHomeDailyCounts(
  runsByDay: Array<{ d: string; n: bigint | number }>,
  year: number,
  month: number,
  daysInMonth: number,
): AdminHomeDailyCount[] {
  const dayMap = new Map(runsByDay.map((row) => [row.d, Number(row.n)]));
  const days: AdminHomeDailyCount[] = [];

  for (let dayIdx = 1; dayIdx <= daysInMonth; dayIdx++) {
    const key = `${year}-${String(month).padStart(2, "0")}-${String(dayIdx).padStart(2, "0")}`;
    const label = `${String(month).padStart(2, "0")}-${String(dayIdx).padStart(2, "0")}`;
    days.push({ day: label, count: dayMap.get(key) ?? 0 });
  }

  return days;
}

export function buildAdminHomeAiStatus(
  activeLLM: AdminHomeActiveLlm,
  lastLLMCall: AdminHomeLastLlmCall,
): AdminHomeAiStatus {
  if (!activeLLM) {
    return { kind: "bad", line: "未启用任何配置 — 检测流程无法运行" };
  }

  const protoLabel = activeLLM.api_protocol === "anthropic" ? "Anthropic API" : "OpenAI 兼容";
  const recentFail = lastLLMCall?.error
    ? `· 最近一次调用失败 (${lastLLMCall.called_at.toLocaleString("zh-CN", { hour12: false }).slice(5, 16)})`
    : "";

  return {
    kind: recentFail ? "warn" : "ok",
    line: `${activeLLM.name} · ${protoLabel} · ${activeLLM.model}${recentFail ? " " + recentFail : ""}`,
  };
}

export function buildAdminHomeSparkSlice(days: AdminHomeDailyCount[], daysInMonth: number) {
  const sparkSlice = days.slice(-Math.min(13, daysInMonth)).map((day) => day.count);
  return {
    sparkSlice,
    sparkMax: Math.max(...sparkSlice, 1),
  };
}

export function buildAdminHomeSparkPath(pts: number[], w = 100, h = 28): string {
  const mn = Math.min(...pts);
  const mx = Math.max(...pts);
  const rng = mx - mn || 1;

  return pts
    .map((point, index) => (
      `${index ? "L" : "M"} ${(index / Math.max(pts.length - 1, 1)) * w} ${h - ((point - mn) / rng) * h}`
    ))
    .join(" ");
}
