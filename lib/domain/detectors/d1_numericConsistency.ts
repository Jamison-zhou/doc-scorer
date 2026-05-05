// lib/domain/detectors/d1_numericConsistency.ts
import type { Issue, Requirement } from "../types";

// 量纲组（D1 字典是算法内在结构，代码常量单源——见 spec §4.2.1 例外条款）
const DIMENSION_GROUPS: Record<string, string> = {
  // 量（人/物计数）
  人: "量", 个人: "量", 位: "量", 名: "量", 员: "量",
  // 件（事务/订单）
  条: "件", 项: "件", 单: "件", 笔: "件",
  // 容器（设备）
  台: "容器", 套: "容器", 部: "容器",
  // 时间
  秒: "时间", 分钟: "时间", 小时: "时间", 天: "时间", 周: "时间", 月: "时间", 年: "时间",
  // 货币
  元: "货币", 万: "货币", 万元: "货币",
  // 百分比
  "%": "百分比", 百分点: "百分比",
  // 单位本身（无量纲组归一）
  GB: "存储", MB: "存储", KB: "存储",
};

const TIME_UNIT_TO_DAYS: Record<string, number> = {
  秒: 1 / 86400, 分钟: 1 / 1440, 小时: 1 / 24,
  天: 1, 周: 7, 月: 30, 年: 365,
};

// 注意：在数字与单位之间允许一个可选的"个"（如"1 个月"），但 "个人" / "个" 单位本身需优先匹配
const UNIT_PATTERN = /(\d+(?:[.,]\d+)*)\s*(?:个(?=月|小时|周|年|星期))?\s*(个人|人员|人|条|个|位|名|员|台|套|部|项|次|笔|单|元|万元|万|分钟|秒|小时|天|周|月|年|%|百分点|GB|MB|KB)/g;

const FULL_TO_HALF = /[０-９]/g;
const CHINESE_NUM_RE = /(?:[一二两三四五六七八九十百千万亿]+)/g;

const CHINESE_DIGIT: Record<string, number> = {
  一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
};

function chineseNumToInt(s: string): number | null {
  // 支持："二百" "三千" "两百人" "千" "万"
  if (/^[一二两三四五六七八九]$/.test(s)) return CHINESE_DIGIT[s];
  let n = 0;
  let cur = 0;
  for (const ch of s) {
    if (CHINESE_DIGIT[ch] !== undefined) {
      cur = CHINESE_DIGIT[ch];
    } else if (ch === "十") {
      n += (cur || 1) * 10; cur = 0;
    } else if (ch === "百") {
      n += (cur || 1) * 100; cur = 0;
    } else if (ch === "千") {
      n += (cur || 1) * 1000; cur = 0;
    } else if (ch === "万") {
      n = (n + cur) * 10000; cur = 0;
    } else if (ch === "亿") {
      n = (n + cur) * 100000000; cur = 0;
    } else {
      return null;
    }
  }
  return n + cur;
}

function normalizeText(s: string): string {
  return s.replace(FULL_TO_HALF, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
          .replace(CHINESE_NUM_RE, (m) => {
            const v = chineseNumToInt(m);
            return v !== null ? String(v) : m;
          });
}

interface NumberPair {
  value: number;
  unit: string;          // 归一后的单位（如 "人"）
  dimensionGroup: string; // "量" / "件" / "时间" 等
  raw: string;           // 原始片段
}

function unitAlias(u: string): string {
  if (u === "人员" || u === "个人") return "人";
  if (u === "万元") return "万";
  return u;
}

function extractPairs(text: string): NumberPair[] {
  const norm = normalizeText(text);
  const pairs: NumberPair[] = [];
  // 用 Array.from 而非 for-of 直接迭代，规避 tsconfig 无 target 时 RegExpStringIterator 的 downlevel 限制
  const matches = Array.from(norm.matchAll(UNIT_PATTERN));
  for (const m of matches) {
    const value = parseFloat(m[1].replace(",", ""));
    const u = unitAlias(m[2]);
    pairs.push({
      value,
      unit: u,
      dimensionGroup: DIMENSION_GROUPS[u] ?? `_${u}_`,
      raw: m[0],
    });
  }
  return pairs;
}

// 时间换算（备用：当前时间组采用"单位不同即报"策略，TIME_UNIT_TO_DAYS 暂未使用，保留供未来语义比较扩展）
// 当前 fallthrough 是单位不同即报，故 compareTimeValues 已移除；保留 TIME_UNIT_TO_DAYS 以便后续扩展。
void TIME_UNIT_TO_DAYS;

function evidenceSnippet(text: string, sub: string): string {
  const idx = text.indexOf(sub);
  if (idx < 0) return sub;
  const start = Math.max(0, idx - 20);
  const end = Math.min(text.length, idx + sub.length + 20);
  return (start > 0 ? "..." : "") + text.slice(start, end) + (end < text.length ? "..." : "");
}

export function detectD1NumericConsistency(req: Requirement): Issue[] {
  const fields: Array<{ key: "name" | "description" | "reason"; text: string; pairs: NumberPair[] }> = [
    { key: "name",        text: req.name,        pairs: extractPairs(req.name) },
    { key: "description", text: req.description, pairs: extractPairs(req.description) },
    { key: "reason",      text: req.reason,      pairs: extractPairs(req.reason) },
  ];

  // Flatten all (field, pair) tuples — covers BOTH cross-field AND within-field comparisons.
  type FieldPair = {
    fieldKey: "name" | "description" | "reason";
    fieldText: string;
    pair: NumberPair;
  };
  const allFP: FieldPair[] = [];
  for (const f of fields) {
    for (const p of f.pairs) {
      allFP.push({ fieldKey: f.key, fieldText: f.text, pair: p });
    }
  }
  if (allFP.length < 2) return []; // 至少需要 2 个 number+unit pair 才能比对

  const issues: Issue[] = [];
  let slotCounter = 0;

  for (let i = 0; i < allFP.length; i++) {
    for (let j = i + 1; j < allFP.length; j++) {
      const A = allFP[i];
      const B = allFP[j];
      const pa = A.pair;
      const pb = B.pair;

      const sameField = A.fieldKey === B.fieldKey;

      // 同 value + 不同量纲组 → 报
      if (pa.value === pb.value && pa.dimensionGroup !== pb.dimensionGroup) {
        issues.push(makeIssue(req, ++slotCounter, A, B,
          `数值一致性: ${A.fieldKey} 与 ${B.fieldKey} 数值相同但量纲不同（${pa.raw} 量纲=${pa.dimensionGroup}，${pb.raw} 量纲=${pb.dimensionGroup}）\n改: 统一量纲或核实两处引用是否指向同一概念`));
      }
      // 同量纲（时间组特殊处理）+ 不同实际值 → 报
      else if (pa.dimensionGroup === pb.dimensionGroup && pa.dimensionGroup === "时间") {
        // 时间组:
        //   - 跨字段(如 name vs description)单位不同 / 数值不同 → 报(typical 口径不一致)
        //   - 同字段同单位不同数值 → 不报: 同一段文字中两个时间值常常是
        //     不同的语义概念(例:"15秒重试窗口 / 30秒禁用倒计时" — Phase G ideal-template 误报来源)
        //   - 同字段不同单位 → 仍报(精度差异,例如"30 天 vs 1 个月"在同一段难以解读)
        if (!sameField && (pa.unit !== pb.unit || pa.value !== pb.value)) {
          issues.push(makeIssue(req, ++slotCounter, A, B,
            `数值一致性: ${A.fieldKey} 与 ${B.fieldKey} 时间口径不一致（${pa.raw} vs ${pb.raw}）\n改: 统一时间单位和数值，或注明两处分别指不同阶段`));
        } else if (sameField && pa.unit !== pb.unit) {
          issues.push(makeIssue(req, ++slotCounter, A, B,
            `数值一致性: ${A.fieldKey} 同字段内时间单位不一致（${pa.raw} vs ${pb.raw}）\n改: 统一使用同一时间单位表达`));
        }
        // sameField + same unit + different value: 不报(同字段内通常是不同业务概念)
      }
      else if (pa.dimensionGroup === pb.dimensionGroup &&
               pa.unit === pb.unit && pa.value !== pb.value) {
        // 非时间组同字段同单位不同数值仍报(例如"4个 vs 5个字段"在同字段内是真不一致)
        issues.push(makeIssue(req, ++slotCounter, A, B,
          `数值一致性: ${A.fieldKey} 与 ${B.fieldKey} 同单位但数值不同（${pa.raw} vs ${pb.raw}）\n改: 核实正确数值并统一，删除矛盾表述`));
      }
    }
  }

  return issues;
}

function makeIssue(
  req: Requirement,
  slot: number,
  A: { fieldKey: string; fieldText: string; pair: NumberPair },
  B: { fieldKey: string; fieldText: string; pair: NumberPair },
  message: string
): Issue {
  const pa = A.pair;
  const pb = B.pair;
  return {
    id: `D1_numeric_consistency_${req.seq}_${slot}`,
    detector: "D1_numeric_consistency",
    severity: "high",
    scope: "single",
    affected_seqs: [req.seq],
    evidence: `${A.fieldKey}: "${evidenceSnippet(A.fieldText, pa.raw)}" / ${B.fieldKey}: "${evidenceSnippet(B.fieldText, pb.raw)}"`,
    message,
  };
}
