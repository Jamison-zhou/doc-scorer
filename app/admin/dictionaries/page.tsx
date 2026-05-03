/**
 * /admin/dictionaries —— P-5 字典维护 (Server Component, P4 Phase 3)
 *
 * 接 Dictionary + DictionaryHistory 表,fallback 到 lib/domain/detectors/defaults.ts
 * 的 hardcoded 默认字典。本轮只读浏览版 (P-5 完整 CRUD 留给 plan Task 20)。
 *
 * 6 个 detector 字典:D2 D4 D5 D6 D7 D10。
 * D1 / D3 不暴露 (LLM 驱动,无字典)。
 */

import { db } from "@/lib/platform/db";
import { DictionariesEditor, type DictTab, type HistoryEntry } from "@/components/admin/DictionariesEditor";
import {
  DEFAULT_D2_DICT,
  DEFAULT_D4_DICT,
  DEFAULT_D5_DICT,
  DEFAULT_D6_DICT,
  DEFAULT_D7_DICT,
  DEFAULT_D10_DICT,
} from "@/lib/domain/detectors/defaults";

// 字典改动少, 5min cache 足以
export const revalidate = 300;

const DETECTOR_META = [
  {
    id: "D2",
    detector_id: "D2_term_drift",
    name: "产品术语对照",
    desc: "标准产品名 ↔ 别名映射;用于纠正招标/需求文档中的不一致命名。",
    fallback: DEFAULT_D2_DICT,
  },
  {
    id: "D4",
    detector_id: "D4_vague_word",
    name: "模糊措辞黑名单",
    desc: "「显著」「大幅」「极大」等定性词;命中后建议替换为可量化指标。",
    fallback: DEFAULT_D4_DICT,
  },
  {
    id: "D5",
    detector_id: "D5_boundary_handling",
    name: "边界处理白名单",
    desc: "需求文档中应明确说明边界 / 异常 / 例外情况的关键词列表。",
    fallback: DEFAULT_D5_DICT,
  },
  {
    id: "D6",
    detector_id: "D6_device_spec",
    name: "设备规格白名单",
    desc: "招标 RFP 中常见设备型号、容量、损耗的官方规格快照(电力 / 工程项目类常用)。",
    fallback: DEFAULT_D6_DICT,
  },
  {
    id: "D7",
    detector_id: "D7_platform_consistency",
    name: "端一致性平台对照",
    desc: "Web / Mobile / 设备端 等平台命名 + 行为一致性的检测词典。",
    fallback: DEFAULT_D7_DICT,
  },
  {
    id: "D10",
    detector_id: "D10_empty_reason",
    name: "空 reason 兜底",
    desc: "需求里 reason 字段为空或仅留占位的检测兜底列表。",
    fallback: DEFAULT_D10_DICT,
  },
];

function dictSize(content: unknown): number {
  if (Array.isArray(content)) return content.length;
  if (content && typeof content === "object") {
    const entries = Object.entries(content);
    let n = 0;
    for (const [, v] of entries) {
      if (Array.isArray(v)) n += v.length;
      else n += 1;
    }
    return n;
  }
  return 0;
}

export default async function DictionariesPage() {
  const dbDicts = await db.dictionary.findMany({
    orderBy: { detector_id: "asc" },
  });
  const dbDictMap = new Map(dbDicts.map((d) => [d.detector_id, d]));

  // 用 detector_id 拼装 tab,db 优先 fallback hardcoded
  const tabs: DictTab[] = DETECTOR_META.map((m) => {
    const dbRow = dbDictMap.get(m.detector_id);
    if (dbRow) {
      return {
        id: m.id,
        detector_id: m.detector_id,
        name: m.name,
        desc: m.desc,
        version: `v${dbRow.version}`,
        n: dictSize(dbRow.content),
        updated_by: dbRow.updated_by,
        updated_at: dbRow.updated_at.toISOString(),
        content: dbRow.content,
        source: "db" as const,
      };
    }
    return {
      id: m.id,
      detector_id: m.detector_id,
      name: m.name,
      desc: m.desc,
      version: "code-default",
      n: dictSize(m.fallback),
      updated_by: "system",
      updated_at: null,
      content: m.fallback as unknown,
      source: "code" as const,
    };
  });

  // 取第一个有 db 记录的字典的 history;无则返回空
  const firstDbId = dbDicts[0]?.id;
  let history: HistoryEntry[] = [];
  if (firstDbId) {
    const hist = await db.dictionaryHistory.findMany({
      where: { dictionary_id: firstDbId },
      orderBy: { changed_at: "desc" },
      take: 10,
    });
    history = hist.map((h) => ({
      version: `v${h.version}`,
      changed_by: h.changed_by,
      changed_at: h.changed_at.toISOString(),
      diff_summary: typeof h.diff === "object" && h.diff != null
        ? (h.diff as Record<string, unknown>)
        : null,
    }));
  }

  return (
    <DictionariesEditor tabs={tabs} initialActive={tabs[0]?.id ?? "D2"} history={history} />
  );
}
