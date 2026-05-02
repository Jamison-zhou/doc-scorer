// lib/domain/detectors/d4_vagueWord.ts
import type { Issue, Requirement } from "../types";
import type { D4VagueWordDict } from "./types";

const NUMBER_AFTER_WINDOW = 5;
const NUMBER_RE = /\d+/;

function evidenceSnippet(text: string, idx: number, len: number): string {
  const start = Math.max(0, idx - 10);
  const end = Math.min(text.length, idx + len + 10);
  return (start > 0 ? "..." : "") + text.slice(start, end) + (end < text.length ? "..." : "");
}

export function detectD4VagueWord(req: Requirement, dict: D4VagueWordDict): Issue[] {
  const issues: Issue[] = [];
  const fields: Array<{ key: string; text: string }> = [
    { key: "name", text: req.name },
    { key: "description", text: req.description },
    { key: "reason", text: req.reason },
  ];

  let slot = 0;
  for (const f of fields) {
    for (const word of dict.words) {
      let from = 0;
      while (true) {
        const idx = f.text.indexOf(word, from);
        if (idx < 0) break;
        // 白名单：模糊词后 NUMBER_AFTER_WINDOW 字内有数字
        const tail = f.text.slice(idx + word.length, idx + word.length + NUMBER_AFTER_WINDOW);
        if (!NUMBER_RE.test(tail)) {
          issues.push({
            id: `D4_vague_word_${req.seq}_${++slot}`,
            detector: "D4_vague_word",
            severity: "low",
            scope: "single",
            affected_seqs: [req.seq],
            evidence: `${f.key}: "${evidenceSnippet(f.text, idx, word.length)}"`,
            message: `使用了模糊词「${word}」`,
          });
        }
        from = idx + word.length;
      }
    }
  }
  return issues;
}
