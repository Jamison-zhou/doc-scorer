import type { RequirementProposal } from "./types";

/**
 * 校验 + 清洗 AI 输出的 proposals：
 * - 剔除 seq 不在 validSeqs 中的 proposal（违反契约 #1）
 * - 剔除 proposed.name/description/reason 任意为空字符串的 proposal
 * - 返回 {clean, dropped} 让调用方记日志
 */
export function sanitizeProposals(
  proposals: unknown,
  validSeqs: Set<number>,
): { clean: RequirementProposal[]; dropped: { seq: unknown; reason: string }[] } {
  if (!Array.isArray(proposals)) return { clean: [], dropped: [] };
  const clean: RequirementProposal[] = [];
  const dropped: { seq: unknown; reason: string }[] = [];

  for (const p of proposals) {
    if (!p || typeof p !== "object") {
      dropped.push({ seq: undefined, reason: "non-object" });
      continue;
    }
    const pp = p as Record<string, unknown>;
    if (typeof pp.seq !== "number" || !validSeqs.has(pp.seq)) {
      dropped.push({ seq: pp.seq, reason: "seq 不在有效 requirements 集合内" });
      continue;
    }
    const proposed = pp.proposed as Record<string, unknown> | undefined;
    if (
      !proposed ||
      typeof proposed.name !== "string" ||
      typeof proposed.description !== "string" ||
      typeof proposed.reason !== "string"
    ) {
      dropped.push({ seq: pp.seq, reason: "proposed 字段缺失或类型错误" });
      continue;
    }
    if (!proposed.description.trim()) {
      dropped.push({ seq: pp.seq, reason: "proposed.description 为空" });
      continue;
    }
    clean.push({
      seq: pp.seq,
      proposed: {
        name: proposed.name as string,
        description: proposed.description as string,
        reason: proposed.reason as string,
      },
      related_issue_ids: Array.isArray(pp.related_issue_ids)
        ? (pp.related_issue_ids.filter((x) => typeof x === "number") as number[])
        : [],
      notes: typeof pp.notes === "string" ? pp.notes : "",
    });
  }
  return { clean, dropped };
}
