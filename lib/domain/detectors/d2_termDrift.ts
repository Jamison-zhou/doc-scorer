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

// 占位 — Task 7 完整实现
export function detectD2TermDrift(
  reqs: Requirement[],
  dict: D2TermDriftDict
): Issue[] {
  void reqs;
  void dict;
  return [];
}
