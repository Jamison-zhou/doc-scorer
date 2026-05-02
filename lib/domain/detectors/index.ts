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

/** 从 configStore 加载所有字典（P3 Task 18 e2e 顺手补全）。
 *
 * 加载顺序(per detector):
 *   1. 从 DB Dictionary 表按 detector_id 查最新一行 → content 当字典(JSON 列)
 *   2. DB 没行 → fallback DEFAULT_*_DICT(代码常量,与 P2 regression 同源)
 *
 * 这样设计兼容三种部署形态:
 *   - 全新 DB(刚 migrate,Dictionary 表空)→ 全部走 DEFAULT,业务可跑
 *   - 部分 detector 已 admin 修改(seed 后 update 过)→ 修改的走 DB,其他走 DEFAULT
 *   - 完全 seed 完毕 → 全部走 DB,生产路径
 *
 * detector_id 与 Dictionary.detector_id 字段约定:小写 d2/d4/d5/d6/d7/d10。
 * Dictionary.@@unique([detector_id, name]) 允许同一 detector 多份字典(版本/AB),
 * 当前 Slim 实现取 updated_at desc 第一行(最新);未来 admin 端再做 active 标记。
 */
export async function loadDictsFromConfigStore(): Promise<CodeDetectorDicts> {
  const { db } = await import("@/lib/platform/db");
  const {
    DEFAULT_D2_DICT,
    DEFAULT_D4_DICT,
    DEFAULT_D5_DICT,
    DEFAULT_D6_DICT,
    DEFAULT_D7_DICT,
    DEFAULT_D10_DICT,
  } = await import("./defaults");

  async function pick<T>(detectorId: string, fallback: T): Promise<T> {
    const row = await db.dictionary.findFirst({
      where: { detector_id: detectorId },
      orderBy: { updated_at: "desc" },
      select: { content: true },
    });
    return row ? (row.content as T) : fallback;
  }

  return {
    d2: await pick("d2", DEFAULT_D2_DICT),
    d4: await pick("d4", DEFAULT_D4_DICT),
    d5: await pick("d5", DEFAULT_D5_DICT),
    d6: await pick("d6", DEFAULT_D6_DICT),
    d7: await pick("d7", DEFAULT_D7_DICT),
    d10: await pick("d10", DEFAULT_D10_DICT),
  };
}
