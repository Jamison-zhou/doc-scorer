/**
 * lib/domain/changeDetector.ts — 大变更检测
 *
 * 对比两版文档文本，计算变更幅度，判断是否为"大修改"。
 * 纯函数，不依赖 DB / LLM，可在 API 预检阶段同步调用。
 *
 * isLarge 触发条件（任一即可）:
 *   - sizeDelta > 0.30（长度变化超过 30%）
 *   - sectionDelta > 2（章节数差值超过 2）
 */

export interface ChangeMagnitude {
  /** |new.length - old.length| / old.length，0~N（无上限） */
  sizeDelta: number;
  /** |new.headings - old.headings|（绝对值） */
  sectionDelta: number;
  /** sizeDelta > 0.30 OR sectionDelta > 2 */
  isLarge: boolean;
  /** 人话描述，undefined 表示无触发条件 */
  reason?: string;
}

/**
 * 提取文档中的标题行数量。
 *
 * 匹配规则（OR 三种格式）:
 *   - Markdown 风格: `## 标题`
 *   - 中文序号: `一、` / `一, ` / `一. `（含空格）
 *   - 数字序号: `1. ` / `1、`
 *
 * 每行独立检查（multiline），不累加缩进层级。
 */
function countHeadings(text: string): number {
  const headingRe = /^(#+\s|[一二三四五六七八九十]+[、,.]\s*|\d+\.\s)/m;
  const lines = text.split("\n");
  let count = 0;
  for (const line of lines) {
    if (headingRe.test(line)) count++;
  }
  return count;
}

/**
 * 检测两版文本的变更幅度。
 *
 * @param oldText  旧版文档纯文本
 * @param newText  新版文档纯文本
 */
export function detectChangeMagnitude(
  oldText: string,
  newText: string,
): ChangeMagnitude {
  // 防 NaN：oldText 为空时视长度为 1（避免 /0）
  const oldLen = Math.max(oldText.length, 1);
  const newLen = newText.length;
  const sizeDelta = Math.abs(newLen - oldLen) / oldLen;

  const oldHeadings = countHeadings(oldText);
  const newHeadings = countHeadings(newText);
  const sectionDelta = Math.abs(newHeadings - oldHeadings);

  const largeBySizeThreshold = 0.30;
  const largeBySectionThreshold = 2;

  const sizeTriggered = sizeDelta > largeBySizeThreshold;
  const sectionTriggered = sectionDelta > largeBySectionThreshold;
  const isLarge = sizeTriggered || sectionTriggered;

  let reason: string | undefined;
  if (sizeTriggered || sectionTriggered) {
    const parts: string[] = [];
    if (sizeTriggered) {
      const pct = Math.round(sizeDelta * 100);
      parts.push(`文档长度变化 ${pct}%`);
    }
    if (sectionTriggered) {
      parts.push(`章节数变化 ${sectionDelta} 节`);
    }
    reason = parts.join("、");
  }

  return { sizeDelta, sectionDelta, isLarge, reason };
}
