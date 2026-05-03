/**
 * /admin/detectors/[id] —— P-9 detector drill-down (Server Component)
 *
 * 单 detector 详情:
 *   - 元信息卡 (id / 名称 / 类型 / 字典版本 / 描述)
 *   - 30 天 KPI (误报 / 误报率)
 *   - 最近 30 个 IssueFeedback (含跳到 run 详情) — 按 issue_id 前缀过滤
 *   - 字典内容预览(有字典的)— 跳到 /admin/dictionaries 编辑
 */

import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/platform/db";
import { DetectorDrillDown, type DetectorDetail, type FeedbackRow } from "@/components/admin/DetectorDrillDown";

export const revalidate = 60;

interface DetectorMetaItem {
  detector_id: string;
  name: string;
  desc: string;
  llm: boolean;
  has_dict: boolean;
}
const DETECTORS: Record<string, DetectorMetaItem> = {
  D1: { detector_id: "D1_numeric_consistency", name: "数值一致性", desc: "跨章节数字 / 单位 / 百分比的一致性", llm: true, has_dict: false },
  D2: { detector_id: "D2_term_drift", name: "产品术语对照", desc: "同一概念用了不同名称(如「用户」「客户」)", llm: false, has_dict: true },
  D3: { detector_id: "D3_closed_loop", name: "闭环承诺", desc: "对甲方的承诺 / 验收 / 服务条款是否给出明确条件", llm: true, has_dict: false },
  D4: { detector_id: "D4_vague_word", name: "模糊措辞", desc: "「显著」「大幅」「优化」等定性词", llm: false, has_dict: true },
  D5: { detector_id: "D5_boundary_handling", name: "边界处理", desc: "异常 / 失败 / 越权 等边界场景是否给出处理方案", llm: false, has_dict: true },
  D6: { detector_id: "D6_device_spec", name: "设备规格", desc: "招标 / 工程类 RFP 中设备型号 / 容量 / 损耗等官方规格对照", llm: false, has_dict: true },
  D7: { detector_id: "D7_platform_consistency", name: "端一致性", desc: "Web / Mobile / 设备端 等多平台命名 + 行为一致性", llm: false, has_dict: true },
  D10: { detector_id: "D10_empty_reason", name: "空 reason", desc: "需求 reason 字段为空或仅留占位的兜底检测", llm: false, has_dict: true },
};

interface PageProps { params: Promise<{ id: string }> }

export default async function DetectorDrillDownPage({ params }: PageProps) {
  const { id } = await params;
  const meta = DETECTORS[id];
  if (!meta) notFound();

  const since = new Date(Date.now() - 30 * 86_400_000);
  const [dict, feedbacks, totalRuns] = await Promise.all([
    meta.has_dict
      ? db.dictionary.findFirst({ where: { detector_id: meta.detector_id } })
      : Promise.resolve(null),
    db.issueFeedback.findMany({
      where: {
        issue_id: { startsWith: `${meta.detector_id}:` },
        created_at: { gte: since },
      },
      orderBy: { created_at: "desc" },
      take: 30,
      include: {
        run: { select: { id: true, file: { select: { filename: true } } } },
        user: { select: { name: true, email: true } },
      },
    }),
    db.detectionRun.count({
      where: { status: "completed", started_at: { gte: since } },
    }),
  ]);

  const fpCount = feedbacks.filter((f) => f.is_false_positive).length;
  const tpCount = feedbacks.length - fpCount;

  const detail: DetectorDetail = {
    id,
    detector_id: meta.detector_id,
    name: meta.name,
    desc: meta.desc,
    llm: meta.llm,
    has_dict: meta.has_dict,
    dict_version: dict ? `v${dict.version}` : meta.has_dict ? "code-default" : null,
    dict_updated_at: dict?.updated_at.toISOString() ?? null,
    dict_updated_by: dict?.updated_by ?? null,
    dict_size: dict ? dictSize(dict.content) : 0,
  };

  const feedbackRows: FeedbackRow[] = feedbacks.map((f) => ({
    id: f.id,
    issue_id: f.issue_id,
    is_false_positive: f.is_false_positive,
    note: f.note,
    created_at: f.created_at.toISOString(),
    user_name: f.user.name,
    user_email: f.user.email ?? "",
    run_id: f.run_id,
    run_filename: f.run.file?.filename ?? "(已删)",
  }));

  return (
    <DetectorDrillDown
      detail={detail}
      feedbacks={feedbackRows}
      stats={{ fp: fpCount, tp: tpCount, total_runs: totalRuns }}
    />
  );
}

function dictSize(content: unknown): number {
  if (Array.isArray(content)) return content.length;
  if (content && typeof content === "object") {
    const obj = content as Record<string, unknown>;
    let n = 0;
    for (const [, v] of Object.entries(obj)) n += Array.isArray(v) ? v.length : 1;
    return n;
  }
  return 0;
}
