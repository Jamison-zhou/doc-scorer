/**
 * dateRange.ts — 时间窗口工具 (Asia/Shanghai 对齐)
 *
 * 时区策略: 用固定 +08:00 偏移构造 UTC timestamp
 * (中国大陆不实施 DST,+08:00 永久有效)
 */

export type RangePreset = "week" | "month" | "quarter" | "year" | "custom";

/** Asia/Shanghai 当前时刻的年/月/日/周信息 */
function nowSH(): { year: number; month: number; day: number; weekday: number } {
  const SH_OFFSET_MS = 8 * 60 * 60 * 1000;
  const shView = new Date(Date.now() + SH_OFFSET_MS);
  return {
    year: shView.getUTCFullYear(),
    month: shView.getUTCMonth(),  // 0-11
    day: shView.getUTCDate(),
    weekday: shView.getUTCDay(),  // 0=Sun
  };
}

/** 把 Asia/Shanghai 的 (年,月 0-based,日) 00:00 转成 UTC Date */
function shMidnight(year: number, month: number, day: number): Date {
  // SH 00:00 = UTC 前一天 16:00 → 用 Date.UTC 传溢出小时 -8 即可
  return new Date(Date.UTC(year, month, day, -8, 0, 0));
}

/**
 * 把预设(或自定义)解析为 { start, end } UTC 边界。
 *
 * - week  : 本周一 00:00 → now
 * - month : 本月  1 日 00:00 → now
 * - quarter: 本季度 1 日 00:00 → now  (Q1=1.1 / Q2=4.1 / Q3=7.1 / Q4=10.1)
 * - year  : 本年  1.1 00:00 → now
 * - custom: customStart → customEnd (均不能为空,否则退化到 month)
 */
export function resolveDateRange(
  preset: RangePreset,
  customStart?: Date,
  customEnd?: Date,
): { start: Date; end: Date } {
  const now = new Date();

  if (preset === "custom") {
    if (customStart && customEnd) {
      return { start: customStart, end: customEnd };
    }
    // 退化
    preset = "month";
  }

  const { year, month, day, weekday } = nowSH();

  switch (preset) {
    case "week": {
      // 周一 = weekday - 1,若当天是周日(0)则退 6 天
      const daysBack = weekday === 0 ? 6 : weekday - 1;
      const start = shMidnight(year, month, day - daysBack);
      return { start, end: now };
    }
    case "month": {
      const start = shMidnight(year, month, 1);
      return { start, end: now };
    }
    case "quarter": {
      // Q1 = month 0-2, Q2 = 3-5, Q3 = 6-8, Q4 = 9-11
      const quarterStartMonth = Math.floor(month / 3) * 3; // 0,3,6,9
      const start = shMidnight(year, quarterStartMonth, 1);
      return { start, end: now };
    }
    case "year": {
      const start = shMidnight(year, 0, 1);
      return { start, end: now };
    }
  }
}

/** 把预设转成中文标签 */
export const RANGE_PRESET_LABEL: Record<RangePreset, string> = {
  week: "本周",
  month: "本月",
  quarter: "本季度",
  year: "本年",
  custom: "自定义",
};
