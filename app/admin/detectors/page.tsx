/**
 * /admin/detectors —— P-8 detector 健康度列表 (Server Component)
 *
 * 8 个 detector (D1-D7 + D10),展示:
 *   - id / name / 描述
 *   - 字典版本 (有字典的:D2 D4 D5 D6 D7 D10;D1/D3 LLM 驱动无字典)
 *   - 字典最近更新人 + 时间
 *   - 30 天 IssueFeedback 误报数(粗指标)
 *   - 命中数留 placeholder (要遍历 detection_report JSON,大开销)
 */

import { db } from "@/lib/platform/db";
import {
  DetectorsHealthTable,
  type DetectorHealth,
} from "@/components/admin/DetectorsHealthTable";

export const revalidate = 120;

interface DetectorMeta {
  id: string;
  detector_id: string;
  name: string;
  desc: string;
  has_dict: boolean;
  llm: boolean;
}

const DETECTORS: DetectorMeta[] = [
  { id: "D1", detector_id: "D1_numeric_consistency", name: "数值一致性", desc: "跨章节数字 / 单位 / 百分比的一致性", has_dict: false, llm: true },
  { id: "D2", detector_id: "D2_term_drift", name: "产品术语对照", desc: "同一概念用了不同名称(如「用户」「客户」)", has_dict: true, llm: false },
  { id: "D3", detector_id: "D3_closed_loop", name: "闭环承诺", desc: "对甲方的承诺 / 验收 / 服务条款是否给出明确条件", has_dict: false, llm: true },
  { id: "D4", detector_id: "D4_vague_word", name: "模糊措辞", desc: "「显著」「大幅」「优化」等定性词,建议替换为可量化指标", has_dict: true, llm: false },
  { id: "D5", detector_id: "D5_boundary_handling", name: "边界处理", desc: "异常 / 失败 / 越权 等边界场景是否给出处理方案", has_dict: true, llm: false },
  { id: "D6", detector_id: "D6_device_spec", name: "设备规格", desc: "招标 / 工程类 RFP 中设备型号 / 容量 / 损耗等官方规格对照", has_dict: true, llm: false },
  { id: "D7", detector_id: "D7_platform_consistency", name: "端一致性", desc: "Web / Mobile / 设备端 等多平台命名 + 行为一致性", has_dict: true, llm: false },
  { id: "D10", detector_id: "D10_empty_reason", name: "空 reason", desc: "需求 reason 字段为空或仅留占位的兜底检测", has_dict: true, llm: false },
];

export default async function DetectorsPage() {
  // 拉所有字典 + 30 天 IssueFeedback false-positive 聚合
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [dicts, fpFeedbacks, detectionRunsCount] = await Promise.all([
    db.dictionary.findMany({ orderBy: { updated_at: "desc" } }),
    db.issueFeedback.findMany({
      where: {
        is_false_positive: true,
        created_at: { gte: since },
      },
      select: { issue_id: true },
    }),
    db.detectionRun.count({
      where: { status: "completed", started_at: { gte: since } },
    }),
  ]);

  const dictMap = new Map(dicts.map((d) => [d.detector_id, d]));

  // issue_id 形如 "D2_term_drift:seq=3:idx=0",前缀就是 detector_id
  const fpByDetector = new Map<string, number>();
  fpFeedbacks.forEach((f) => {
    const det = f.issue_id.split(":")[0] ?? "";
    fpByDetector.set(det, (fpByDetector.get(det) ?? 0) + 1);
  });

  const rows: DetectorHealth[] = DETECTORS.map((d) => {
    const dict = dictMap.get(d.detector_id);
    return {
      id: d.id,
      detector_id: d.detector_id,
      name: d.name,
      desc: d.desc,
      has_dict: d.has_dict,
      llm: d.llm,
      dict_version: dict ? `v${dict.version}` : (d.has_dict ? "code-default" : "—"),
      dict_updated_at: dict?.updated_at.toISOString() ?? null,
      dict_updated_by: dict?.updated_by ?? null,
      fp_count_30d: fpByDetector.get(d.detector_id) ?? 0,
    };
  });

  return <DetectorsHealthTable rows={rows} runsContext={detectionRunsCount} />;
}
