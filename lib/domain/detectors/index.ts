// lib/domain/detectors/index.ts
import type { Issue, Requirement } from "../types";
import { detectD1NumericConsistency } from "./d1_numericConsistency";
import { detectD4VagueWord } from "./d4_vagueWord";
import { detectD6Device } from "./d6_device";
import { detectD10EmptyReason } from "./d10_emptyReason";
import type { D4VagueWordDict, D6DeviceDict, D10EmptyReasonDict } from "./types";

export interface CodeDetectorDicts {
  d4: D4VagueWordDict;
  d6: D6DeviceDict;
  d10: D10EmptyReasonDict;
  // P2 加：d2, d5, d7
}

/**
 * 跑所有代码侧 detector（P1 含 D1/D4/D6/D10），按 seq 串行（耗时 < 50ms）。
 * D2 / D5 / D7 在 P2 加入。
 * D3（LLM detector）由调用方单独编排，不在此处。
 */
export async function runCodeDetectors(
  requirements: Requirement[],
  dicts: CodeDetectorDicts
): Promise<Issue[]> {
  const all: Issue[] = [];
  for (const req of requirements) {
    all.push(...detectD1NumericConsistency(req));
    all.push(...detectD4VagueWord(req, dicts.d4));
    all.push(...detectD6Device(req, dicts.d6));
    all.push(...detectD10EmptyReason(req, dicts.d10));
  }
  return all;
}

/** 从 configStore 加载所有字典（P1 版本，仅 4 detector）。
 *  Task 15 deferred for Docker — this function will fail at runtime until Task 15 lands.
 *  Tests use stubDicts directly via runCodeDetectors, NOT this function.
 */
export async function loadDictsFromConfigStore(): Promise<CodeDetectorDicts> {
  throw new Error(
    "configStore not yet implemented (P1 Task 15 deferred for Docker setup). " +
    "Tests must construct dicts manually."
  );
}
