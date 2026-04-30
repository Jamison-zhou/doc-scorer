import type { Extraction, Requirement } from "./types";

/**
 * 把结构化的 extraction + requirements 序列化成"看起来像原始文档"的纯文本，
 * 喂回评分流水线复评。
 *
 * 用于 /api/rescore（用户编辑/AI 改写后的版本要再评一次）。
 */
export function synthesizeDocText(
  extraction: Pick<Extraction, "project_name" | "delivery_date" | "client_contact">,
  requirements: Requirement[]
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
    lines.push(`### ${seq}. ${r.name}`);
    if (Array.isArray(r.platforms) && r.platforms.length > 0) {
      lines.push(`涉及端：${r.platforms.join("、")}`);
    }
    if (r.description) {
      lines.push("");
      lines.push(`功能描述：${r.description}`);
    }
    if (r.reason) {
      lines.push("");
      lines.push(`新增原因/业务背景：${r.reason}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}
