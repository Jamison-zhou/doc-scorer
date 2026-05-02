// lib/domain/detectors/d2_termDrift.ts
//
// D2 术语漂移检测器（改造 v2，治理 dogfood 大文档误报）：
// - n-gram 上限 4 字（原 6 字）：5/6 字几乎都是错切
// - 虚词起止过滤：首/末字单字虚词（的/和/在/可/不…）的 n-gram 直接拒绝
// - 双向子串吞并：除了"长串频次≥短串则短串冗余"，也"短串频次≥长串×2 则长串错切"
// - 概念簇过滤（shareConceptCluster）：a/b 共享一个出现在 ≥3 候选中的 ≥2 字子串 → 同概念簇下细分，不算漂移
// - levenshtein=1 仅 min(len)≥3 适用：中文 2 字 lev=1 误报率太高（输入/导入/收入/导出/价格/表格/设置/配置）
// - 共前/后缀长度差由 ≤2 收紧到 ≤1
import type { Issue, Requirement } from "../types";
import type { D2TermDriftDict } from "./types";

const CHINESE_RUN_RE = /[一-龥]+/g;
const MIN_NGRAM_LEN = 2;
const MAX_NGRAM_LEN = 4;

const BOUNDARY_PARTICLES = new Set<string>([
  // 助词
  "的", "地", "得", "了", "着", "过",
  // 连词
  "和", "与", "或", "及", "并", "且", "跟",
  // 介词
  "在", "对", "为", "给", "把", "被", "由", "从", "到", "向", "以", "按",
  // 代词/限定词
  "之", "其", "此", "彼", "该", "各", "所", "某", "另", "本",
  // 副词
  "也", "还", "又", "再", "就", "才", "已", "都", "则", "即",
  // 方位词
  "中", "上", "下", "内", "外", "前", "后", "间", "旁", "左", "右",
  // 量词修饰
  "个", "些", "几", "每",
  // 否定/判断
  "是", "非", "等", "不", "没", "无", "未",
  // 情态/能愿
  "可", "需", "应", "会", "要", "能", "让",
  // 数字（避免"一X"/"二X"等）
  "一", "二", "三", "四", "五", "六", "七", "八", "九", "十",
]);

function hasValidBoundary(s: string): boolean {
  return !BOUNDARY_PARTICLES.has(s[0]) && !BOUNDARY_PARTICLES.has(s[s.length - 1]);
}

export function extractCandidateNouns(
  texts: string[],
  dict: D2TermDriftDict
): Set<string> {
  const blacklist = new Set(dict.noise_blacklist);
  const counts = new Map<string, number>();

  for (const text of texts) {
    const runs = text.match(CHINESE_RUN_RE) ?? [];
    for (const run of runs) {
      for (let len = MIN_NGRAM_LEN; len <= MAX_NGRAM_LEN; len++) {
        for (let i = 0; i + len <= run.length; i++) {
          const cand = run.slice(i, i + len);
          if (blacklist.has(cand)) continue;
          if (!hasValidBoundary(cand)) continue;
          counts.set(cand, (counts.get(cand) ?? 0) + 1);
        }
      }
    }
  }

  // 频次 ≥ 2 才保留
  const survivors: Array<{ word: string; count: number }> = [];
  counts.forEach((n, cand) => {
    if (n >= 2) survivors.push({ word: cand, count: n });
  });

  // 子串吞并：长串频次 ≥ 短串频次 → 短串冗余
  // 注：v1 曾有反向吞并（短串频次 ≥ 长串×2 → 长串错切），但因 MAX_NGRAM_LEN=4 后 5+ 字已无候选，
  // 反向吞并仅会误伤 4 字真术语（如「用户类别」被「类别」高频反向吞），故移除。
  // 同概念簇内的 4 字变体由 shareConceptCluster 处理。
  const surviving = new Map<string, number>();
  const byLenDesc = survivors.slice().sort((a, b) => b.word.length - a.word.length);
  for (const { word, count } of byLenDesc) {
    let subsumed = false;
    for (const longer of Array.from(surviving.keys())) {
      if (longer.length > word.length && longer.includes(word)) {
        const longerCount = surviving.get(longer)!;
        if (longerCount >= count) {
          subsumed = true;
          break;
        }
      }
    }
    if (!subsumed) surviving.set(word, count);
  }

  return new Set(surviving.keys());
}

/** Levenshtein 距离 */
function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array(n + 1).fill(0).map((_, i) => i);
  let curr = new Array(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      curr[j] = Math.min(
        curr[j - 1] + 1,
        prev[j] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

interface CandidateInfo {
  word: string;
  reqsContaining: Set<number>;
}

function buildCandidateInfo(
  reqs: Requirement[],
  candidates: Set<string>
): Map<string, CandidateInfo> {
  const info = new Map<string, CandidateInfo>();
  Array.from(candidates).forEach((cand) => {
    const reqsContaining = new Set<number>();
    for (const r of reqs) {
      const text = `${r.name}\n${r.description}\n${r.reason}`;
      if (text.includes(cand)) reqsContaining.add(r.seq);
    }
    info.set(cand, { word: cand, reqsContaining });
  });
  return info;
}

// 概念簇统计：每个 ≥2 字子串作为"严格内部子串"覆盖了多少候选词
// （sub == c 自身的情况不计入；只有"<前缀>+sub" 或 "sub+<后缀>" 的变体才算簇成员）
// 这样：「类别」 cluster 计数 = #{用户类别, 人员类别} = 2，不会因为 「类别」 自身候选导致 +1
export function buildClusterMap(candidates: Set<string>): Map<string, number> {
  const clusterCount = new Map<string, number>();
  for (const c of Array.from(candidates)) {
    const seenInThis = new Set<string>();
    for (let len = 2; len <= c.length; len++) {
      for (let i = 0; i + len <= c.length; i++) {
        const sub = c.slice(i, i + len);
        if (sub === c) continue; // 严格内部子串，排除 sub == c
        seenInThis.add(sub);
      }
    }
    for (const sub of Array.from(seenInThis)) {
      clusterCount.set(sub, (clusterCount.get(sub) ?? 0) + 1);
    }
  }
  return clusterCount;
}

// a 与 b 是否共享一个出现在 ≥CLUSTER_THRESHOLD 候选中的 ≥2 字子串（同概念簇）
// 阈值 ≥4：避开"订单状/订单状态/订单状况"中残余 3-字串把「订单」计数膨胀到 3 误判同簇
const CLUSTER_THRESHOLD = 4;
function shareConceptCluster(
  a: string,
  b: string,
  clusterCount: Map<string, number>
): boolean {
  for (let len = 2; len <= Math.min(a.length, b.length); len++) {
    for (let i = 0; i + len <= a.length; i++) {
      const sub = a.slice(i, i + len);
      if (b.includes(sub) && (clusterCount.get(sub) ?? 0) >= CLUSTER_THRESHOLD) {
        return true;
      }
    }
  }
  return false;
}

function isDriftPair(
  a: string,
  b: string,
  synonymMap: Map<string, "equivalent" | "ignore_drift">,
  clusterCount: Map<string, number>
): { hit: boolean; ignore: boolean } {
  if (a === b) return { hit: false, ignore: false };

  const key1 = `${a}|${b}`;
  const key2 = `${b}|${a}`;
  if (synonymMap.has(key1)) {
    const mode = synonymMap.get(key1)!;
    return { hit: mode === "equivalent", ignore: mode === "ignore_drift" };
  }
  if (synonymMap.has(key2)) {
    const mode = synonymMap.get(key2)!;
    return { hit: mode === "equivalent", ignore: mode === "ignore_drift" };
  }

  // 同概念簇过滤：a/b 共享 ≥3 候选中的 ≥2 字子串 → 同概念下细分，不算漂移
  if (shareConceptCluster(a, b, clusterCount)) {
    return { hit: false, ignore: true };
  }

  // 公共后缀 2 字 + 长度差 ≤1（原 ≤2 太宽）
  if (a.length >= 2 && b.length >= 2 && a.slice(-2) === b.slice(-2)) {
    if (Math.abs(a.length - b.length) <= 1) return { hit: true, ignore: false };
  }
  // 公共前缀 2 字 + 长度差 ≤1
  if (a.length >= 2 && b.length >= 2 && a.slice(0, 2) === b.slice(0, 2)) {
    if (Math.abs(a.length - b.length) <= 1) return { hit: true, ignore: false };
  }
  // 编辑距离 1：仅 min(len) ≥3 才适用（中文 2 字 lev=1 误报率太高）
  if (
    Math.min(a.length, b.length) >= 3 &&
    Math.abs(a.length - b.length) <= 1 &&
    levenshtein(a, b) === 1
  ) {
    return { hit: true, ignore: false };
  }
  return { hit: false, ignore: false };
}

export function detectD2TermDrift(
  reqs: Requirement[],
  dict: D2TermDriftDict
): Issue[] {
  const synonymMap = new Map<string, "equivalent" | "ignore_drift">();
  for (const p of dict.synonym_pairs) {
    synonymMap.set(`${p.a}|${p.b}`, p.mode);
  }

  const allTexts = reqs.flatMap((r) => [r.name, r.description, r.reason]);
  const candidates = extractCandidateNouns(allTexts, dict);
  const cands = Array.from(candidates).sort((a, b) => b.length - a.length);

  const info = buildCandidateInfo(reqs, candidates);
  const clusterCount = buildClusterMap(candidates);

  const issues: Issue[] = [];
  const seenPair = new Set<string>();
  let slot = 0;

  for (let i = 0; i < cands.length; i++) {
    for (let j = i + 1; j < cands.length; j++) {
      const a = cands[i], b = cands[j];
      const pairKey = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (seenPair.has(pairKey)) continue;

      const { hit, ignore } = isDriftPair(a, b, synonymMap, clusterCount);
      if (ignore) {
        seenPair.add(pairKey);
        continue;
      }
      if (!hit) continue;

      const aReqs = info.get(a)!.reqsContaining;
      const bReqs = info.get(b)!.reqsContaining;
      const allReqs = new Set<number>();
      Array.from(aReqs).forEach((s) => allReqs.add(s));
      Array.from(bReqs).forEach((s) => allReqs.add(s));

      if (allReqs.size < 2) continue;
      const aOnly = Array.from(aReqs).filter((s) => !bReqs.has(s));
      const bOnly = Array.from(bReqs).filter((s) => !aReqs.has(s));
      if (aOnly.length === 0 && bOnly.length === 0) continue;

      seenPair.add(pairKey);
      const aReqList = Array.from(aReqs).sort((x, y) => x - y);
      const bReqList = Array.from(bReqs).sort((x, y) => x - y);
      const allReqList = Array.from(allReqs).sort((x, y) => x - y);
      issues.push({
        id: `D2_term_drift_${++slot}`,
        detector: "D2_term_drift",
        severity: "mid",
        scope: "cross",
        affected_seqs: allReqList,
        evidence: `「${a}」(seq ${aReqList.join(",")}) ↔ 「${b}」(seq ${bReqList.join(",")})`,
        message: `术语漂移:同一概念在不同需求中使用了不同表述「${a}」/「${b}」`,
      });
    }
  }
  return issues;
}
