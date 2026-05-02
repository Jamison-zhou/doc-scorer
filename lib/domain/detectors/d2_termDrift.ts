// lib/domain/detectors/d2_termDrift.ts
import type { Issue, Requirement } from "../types";
import type { D2TermDriftDict } from "./types";

const CHINESE_RUN_RE = /[一-龥]+/g;

export function extractCandidateNouns(
  texts: string[],
  dict: D2TermDriftDict
): Set<string> {
  const blacklist = new Set(dict.noise_blacklist);
  const counts = new Map<string, number>();

  for (const text of texts) {
    const runs = text.match(CHINESE_RUN_RE) ?? [];
    for (const run of runs) {
      for (let len = 2; len <= 6; len++) {
        for (let i = 0; i + len <= run.length; i++) {
          const cand = run.slice(i, i + len);
          if (blacklist.has(cand)) continue;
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

  // 子串吞并:若 X⊂Y 且 count(Y) >= count(X),则丢弃 X(避免冗余短串)
  const sorted = survivors.slice().sort((a, b) => b.word.length - a.word.length);
  const result = new Set<string>();
  for (const { word, count } of sorted) {
    let subsumed = false;
    Array.from(result).some((longer) => {
      if (longer.length > word.length && longer.includes(word)) {
        const longerCount = counts.get(longer) ?? 0;
        if (longerCount >= count) {
          subsumed = true;
          return true;
        }
      }
      return false;
    });
    if (!subsumed) result.add(word);
  }
  return result;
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

function isDriftPair(
  a: string,
  b: string,
  synonymMap: Map<string, "equivalent" | "ignore_drift">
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

  // 公共后缀: 最后 2 字相同, 长度差 ≤ 2
  if (a.length >= 2 && b.length >= 2 && a.slice(-2) === b.slice(-2)) {
    if (Math.abs((a.length - 2) - (b.length - 2)) <= 2) return { hit: true, ignore: false };
  }
  // 公共前缀
  if (a.length >= 2 && b.length >= 2 && a.slice(0, 2) === b.slice(0, 2)) {
    if (Math.abs((a.length - 2) - (b.length - 2)) <= 2) return { hit: true, ignore: false };
  }
  // 编辑距离 1 + 长度差 ≤ 1
  if (Math.abs(a.length - b.length) <= 1 && levenshtein(a, b) === 1) {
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

  const issues: Issue[] = [];
  const seenPair = new Set<string>();
  let slot = 0;

  for (let i = 0; i < cands.length; i++) {
    for (let j = i + 1; j < cands.length; j++) {
      const a = cands[i], b = cands[j];
      const pairKey = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (seenPair.has(pairKey)) continue;

      const { hit, ignore } = isDriftPair(a, b, synonymMap);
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
