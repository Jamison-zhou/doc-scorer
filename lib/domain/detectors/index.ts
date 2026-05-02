// lib/domain/detectors/index.ts
import type { Issue, Requirement } from "../types";
import type { LLMClient } from "@/lib/platform/llm";
import { detectD1NumericConsistency } from "./d1_numericConsistency";
import { detectD2TermDrift } from "./d2_termDrift";
import { runD3Batch } from "./d3_closedLoop";
import { detectD4VagueWord } from "./d4_vagueWord";
import { detectD5Boundary } from "./d5_boundary";
import { detectD6Device } from "./d6_device";
import { detectD7Platform } from "./d7_platform";
import { detectD10EmptyReason } from "./d10_emptyReason";
import type { D2TermDriftDict, D4VagueWordDict, D5BoundaryDict, D6DeviceDict, D7PlatformDict, D10EmptyReasonDict } from "./types";

export interface CodeDetectorDicts {
  d2: D2TermDriftDict;
  d4: D4VagueWordDict;
  d5: D5BoundaryDict;
  d6: D6DeviceDict;
  d7: D7PlatformDict;
  d10: D10EmptyReasonDict;
}

/**
 * 跑所有代码侧 detector（P2 含 D1/D2/D4/D5/D6/D7/D10），按 seq 串行（耗时 < 50ms）。
 * D2 是跨需求 detector,签名特殊:接收 Requirement[],在 per-req 循环外单独调用。
 * D3（LLM detector）由调用方单独编排，不在此处。
 */
export async function runCodeDetectors(
  requirements: Requirement[],
  dicts: CodeDetectorDicts
): Promise<Issue[]> {
  const all: Issue[] = [];
  // per-req detectors
  for (const req of requirements) {
    all.push(...detectD1NumericConsistency(req));
    all.push(...detectD4VagueWord(req, dicts.d4));
    all.push(...detectD5Boundary(req, dicts.d5));
    all.push(...detectD6Device(req, dicts.d6));
    all.push(...detectD7Platform(req, dicts.d7));
    all.push(...detectD10EmptyReason(req, dicts.d10));
  }
  // 跨需求 detector(D2)
  all.push(...detectD2TermDrift(requirements, dicts.d2));
  return all;
}

/**
 * 跑所有 LLM 侧 detector（P2 仅 D3）。与 runCodeDetectors 平行,
 * 调用方负责合并两侧的 issues。空 reqs 不调 LLM。
 */
export async function runLLMDetectors(
  requirements: Requirement[],
  llm: LLMClient
): Promise<Issue[]> {
  if (requirements.length === 0) return [];
  return runD3Batch(requirements, llm);
}

/** 从 configStore 加载所有字典（P2 版本，含 D1/D4/D5/D6/D7/D10）。
 *  Task 15 deferred for Docker — this function will fail at runtime until P3 Task 15 lands.
 *  Tests use stubDicts directly via runCodeDetectors, NOT this function.
 */
export async function loadDictsFromConfigStore(): Promise<CodeDetectorDicts> {
  throw new Error(
    "configStore not yet implemented (P3 will implement when Docker DB is set up). " +
    "Tests must construct dicts manually."
  );
}
