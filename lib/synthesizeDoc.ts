import type { Extraction, Requirement } from "./types";

/**
 * 把结构化的 extraction + requirements 序列化成"看起来像原始文档"的纯文本，
 * 喂回评分流水线复评。
 *
 * 用于 /api/rescore（用户编辑/AI 改写后的版本要再评一次）。
 *
 * 当 origReqs 提供时（复评模式），合成文档带原始内容标注，让 AI 看到改写前后的差异，
 * 避免 AI 在精简版上"光秃秃"地扫到更多 missing 项导致重复扣分。
 * 当 origReqs 缺失时（非复评模式），只输出当前 requirements 内容（向后兼容）。
 */
export function synthesizeDocText(
  extraction: Pick<Extraction, "project_name" | "delivery_date" | "client_contact">,
  requirements: Requirement[],
  origReqs?: Requirement[]
): string {
  const lines: string[] = [];

  lines.push("# 售前需求确认单");
  lines.push("");

  // 基础信息
  lines.push("## 基础信息");
  if (extraction.project_name) lines.push(`项目名称：${extraction.project_name}`);
  if (extraction.delivery_date) lines.push(`交付日期：${extraction.delivery_date}`);
  if (extraction.client_contact?.name) lines.push(`甲方负责人：${extraction.client_contact.name}`);
  if (extraction.client_contact?.contact_info)
    lines.push(`联系方式：${extraction.client_contact.contact_info}`);
  lines.push("");

  // 需求清单
  lines.push("## 需求清单");
  lines.push("");

  for (const r of requirements) {
    const seq = String(r.seq).padStart(2, "0");
    const orig = origReqs?.find((o) => o.seq === r.seq);

    // 判断是否被合议修改过
    const wasModified = orig
      ? orig.name !== r.name ||
        orig.description !== r.description ||
        (orig.reason ?? "") !== (r.reason ?? "")
      : false;

    lines.push(`### ${seq}. ${r.name}`);
    if (Array.isArray(r.platforms) && r.platforms.length > 0) {
      lines.push(`涉及端：${r.platforms.join("、")}`);
    }

    if (wasModified) {
      lines.push("");
      lines.push("【该条需求经合议修订】");
    }

    if (r.description) {
      lines.push("");
      lines.push(`功能描述（${wasModified ? "修订版" : "原文"}）：${r.description}`);
    }
    // 如果合议改了 description，把原描述也带上以便 AI 对照
    if (wasModified && orig && orig.description !== r.description && orig.description) {
      lines.push("");
      lines.push(`> 修订前描述（仅供对照）：${orig.description}`);
    }

    if (r.reason) {
      lines.push("");
      lines.push(`新增原因/业务背景（${wasModified ? "修订版" : "原文"}）：${r.reason}`);
    }
    if (
      wasModified &&
      orig &&
      (orig.reason ?? "") !== (r.reason ?? "") &&
      orig.reason
    ) {
      lines.push("");
      lines.push(`> 修订前业务背景（仅供对照）：${orig.reason}`);
    }

    lines.push("");
  }

  // 给 AI 的元说明
  if (origReqs) {
    lines.push("---");
    lines.push("");
    lines.push(
      '**评审说明**：本次为复评。需求清单中标"该条需求经合议修订"的，请基于"修订版"内容评分；带"修订前"标注的为原文，仅供对照判断改写是否真正解决了问题，不要重复扣原文已修复的问题。'
    );
    lines.push("");
  }

  return lines.join("\n");
}
