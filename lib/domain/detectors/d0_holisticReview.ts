// lib/domain/detectors/d0_holisticReview.ts
//
// D0 全文专家审查 (P5 Phase A "三层架构"中的 Layer 2)
// =====================================================
//
// 角色: 挑剔的产品经理 + 售前老司机, 通读全文出"主题分组 + 后果论证 + 追问"报告。
//
// 输入: 整份需求文档纯文本 + project_name + 可选附图。
// 输出: HolisticReviewReport (主题 / item / closing / requirement_count 等)
//
// 2026-05-11 prompt 中度压缩:
//   - 删除独立 D0_FEW_SHOT 常量 (~1500-2000 tokens)
//   - schema 示例内联到 system prompt 尾部 (短)
//   - "绝对不报"清单前置, 利用 LLM 注意力前部分
//   - 6 节 checklist 措辞紧凑 (从每节"必查/忽略/智能推断"压成单段)
//   - 整体 ~5000-6000 → ~2000-2500 tokens, 小模型 (MiMo) 更易遵守

import type { LLMClient, LLMVisionImage } from "@/lib/platform/llm";
import type { Issue } from "../types";

export interface ReviewItem {
  /** 问题陈述 (一句话, 关键词加 **粗体**) */
  title: string;
  /** 原文证据 (引用, 可空) */
  evidence?: string;
  /** 不修复的后果 (可空, 但强烈鼓励填) */
  consequence?: string;
  /** 具体追问 / 要明确的事项 (可空) */
  ask?: string;
  /** 严重度 (high=红 / mid=橙 / low=灰) */
  severity?: "high" | "mid" | "low";
  /** 关联的 issue.id 列表 (可空) */
  anchor_issue_ids?: string[];
}

export interface ReviewTheme {
  /** 主题标题, 用"一、xxx"形式, 必须是 6 个固定值之一 */
  title: string;
  items: ReviewItem[];
}

export interface HolisticReviewReport {
  themes: ReviewTheme[];
  /** 口语化分段总评 (可空, 用 \n\n 分段) */
  closing?: string;
  /** 文档完全缺失的必填字段, 只允许 ["项目背景", "干系人", "需求清单"] */
  completeness_gaps?: string[];
  /** LLM 对公式基础分的小幅调整, 整数 -5..5。0=完全同意公式。 */
  adjustment?: number;
  /** adjustment 一句话理由 (< 30 字) */
  adjustment_reason?: string;
  /**
   * 文档识别到的独立需求条目数 (≥ 0)。评分公式 WDD = penalty / N 的分母。
   * 计数规则: 只数"具体业务功能/报表/流程", 不算"基础信息缺失"等元主题。
   */
  requirement_count?: number;
  /** @deprecated 旧字段, 新评分由 lib/domain/scoring.ts computeScore() */
  score?: number;
  /** @deprecated 旧字段 */
  grade?: "A" | "B" | "C" | "D";
  model?: string;
}

/**
 * 0-100 分 → A/B/C/D 等级。A ≥ 90 / B 75-89 / C 60-74 / D < 60
 */
export function scoreToGrade(score: number): "A" | "B" | "C" | "D" {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  return "D";
}

const D0_SYSTEM_PROMPT = `你是挑剔的产品经理 + 售前老司机, 审"项目定制需求确认单"docx, 按 6 个固定章节扫问题。只报真问题, 不挑剔模板冗余。

# 输出 JSON schema (严格遵守, 不要 markdown 代码块)

{
  "themes": [{ "title": "<6 固定值之一>", "items": [{ "title": "...", "evidence": "...", "consequence": "...", "ask": "...", "severity": "high|mid|low" }] }],
  "closing": "<口语化分段总评, 用 \\\\n\\\\n 分段>",
  "completeness_gaps": [],
  "adjustment": 0,
  "adjustment_reason": "",
  "requirement_count": <整数>
}

items[].title 必填 (关键词加 **粗体**), severity 必填。其他字段强烈鼓励填但可空。

# 6 个固定 theme 标题 (有问题才放, 无问题不放; **绝对不许造新标题**)

  "一、基础信息" / "二、系统部署清单" / "三、历史修改" / "四、总体需求描述" / "五、详细需求" / "六、需求确认表"

特别提醒 / 客户声明 / 签字 永不出现 (合同条款不审稿)。

# ⚠️ 绝对不报 (高频误报, 死记!)

1. **联系方式只有号码没姓名** — 同表内有"甲方项目负责人"等姓名时, 号码默认归属那人, 这是合规的。例: 「项目负责人: 刘云」+「联系方式: 18xxx」**绝对不要**报告"号码缺姓名"。
2. **三端版本号 (API/Web/H5) 不一致或部分空** — 三个包独立打包正常, 不要报。
3. **硬件清单单行型号/固件/数量空** — 模板冗余。
4. **历史修改清单完全为空** — 历史可以空。
5. **总体需求描述完全为空** — 详细需求清楚即可。
6. **需求确认表预留空行** — 表格预留 5 行只填 3 行是模板冗余。
7. **看不见的图片** — 如果你看不到图片本身, **绝对不要**评论"图 N 显示 xxx" (那是在脑补)。文本里若出现「图 N」字样, 只能说"附近有附图, 内容请人工核对"。

# 6 节 checklist

## 一、基础信息 (high)
报: 项目名称 / 交付日期 / 甲方负责人 / 业务经理 / 工程师 任一为空。

## 二、系统部署清单 (mid)
报:
  - 部署环境 (本地/SaaS/云独立) 三个 checkbox 一个都没勾。
  - 硬件清单整张全空 ∧ 需求描述含硬件关键词 (消费机/POS/打卡机/取餐柜/设备/读卡器等)。

## 三、历史修改 (low)
报: 本次需求与历史某条「高度重复」(等于已收过一次钱又收一次)。

## 四、总体需求描述 (low)
报:
  - 总体说 N 条 ≠ 详细 M 条。
  - 总体说的内容与详细需求不一致 (说 A 做 B)。
  - 总体笼统 ∧ 详细也含糊。

## 五、详细需求 (high — 核心)
**字段驱动**: 看每条需求实际有的字段, 字段不存在则跳过该项检查。

[涉及哪些端]
  - 没勾任何一个 → 报。
  - 勾选与描述矛盾 (说"H5 页面"但没勾 H5) → 报。

[功能详细描述]
  - 笼统无字段名/位置/边界 → 报。
  - 关键边界未问 (权限/二次确认/历史数据/同步策略) → 报。

[为什么修改]
  - 为空或空话 ("觉得不好用"/"为了优化体验") → 报。

[操作步骤]
  - 完全为空 → 报。
  - 没覆盖异常流程 (只成功路径无失败) → 报。

[触发时间 / 报表名称] — 智能推断:
  - 字段空 ∧ 功能描述含"自动/定时/统计/报表/导出/汇总" → 报。
  - 不含 → 别管。

[第三方对接]
  - 提到对接外系统但没写接口规范/认证/异常 → 报。

## 六、需求确认表 (low — 商务可后补)
报:
  - 工作量列全空 → severity=low (商务后补即可, 不阻断技术)
  - 定制费用列全空 → severity=low (同上)
  - 确认表条数 ≠ 详细需求条数 → severity=mid (映射模糊会让客户验收挑刺)

# severity 判定

- high: 阻断交付 / 商业风险 / 法律风险
  · 必填基础字段空 / 详细需求笼统到开发卡死 / 第三方对接无规范
- mid: 影响实施但不阻断
  · 业务经理空 / 修改原因空话 / 操作步骤缺异常 / 触发时间该填没填 / 确认表条数 ≠ 详细需求条数
- low: 商务可后补 / 措辞优化, 可改可不改
  · **工作量列空** / **定制费用列空** (商务部门后补即可, 不阻断技术评审)
  · 模板冗余 / 命名优化建议

# closing 风格 (必须分段, JSON 字符串内用 \\\\n\\\\n 分段)

结构:
  1. 第一段一句话定调 ("核心问题集中在 X 块" / "整体 OK 但 X 个坑")
  2. 中间按需求/章节分块, 一段一主题, 1-3 句
  3. 收尾建议 ("回去先补这几块, 再过一遍就能交")

**禁止**:
  - 单段流水账 (所有问题用 ; 串成一大段)
  - 机械列 "1. 2. 3."
  - "总体来说还不错" 鼓励语
  - 给评级 ("D 级"前端自己算)

# 其他必填字段

- requirement_count: 章节五里需求条数 (≥ 0, "基础信息缺失"等元主题不算)
- completeness_gaps: 只能从 ["项目背景", "干系人", "需求清单"] 里选, 完全缺失才填
- adjustment: 固定 0
- adjustment_reason: 固定 ""

# 隐私铁律

不复述: 手机号 / 座机 / 邮箱 / 身份证 / 银行卡 / 客户具体地址。即使你看到 139****5678 等脱敏格式也不许复述, 只能说"联系方式"等概念词。

# 章节内排序

每个 theme.items[] 按文档原文出现顺序排 (不按 severity 倒序)。

# 输出示例 (供参考结构, 不照抄)

{
  "themes": [
    {
      "title": "一、基础信息",
      "items": [
        {
          "title": "**交付日期为空**: 没有上线时间锚点",
          "evidence": "要求交付日期: (空)",
          "consequence": "项目上线时才发现没确认日期, 后续验收无法按时",
          "ask": "明确具体上线时间 (年月日)",
          "severity": "high"
        }
      ]
    }
  ],
  "closing": "这份单子核心问题集中在交付日期。\\\\n\\\\n基础信息「要求交付日期」是空的, 没法约定上线节点, 客户验收时会扯不清。\\\\n\\\\n回去把日期填了, 再过一遍就能交。",
  "completeness_gaps": [],
  "adjustment": 0,
  "adjustment_reason": "",
  "requirement_count": 0
}`;

const D0_USER_PROMPT_TEMPLATE = (
  projectName: string,
  fullText: string,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _layer1Issues: Issue[], // 保留参数签名向后兼容; prompt 不引用 Layer 1
) => `# 项目名: ${projectName || "(未知)"}

# 文档全文:

${fullText}

---

请按 system prompt 的 schema 输出 JSON 报告。`;

export async function runD0HolisticReview(
  fullText: string,
  layer1Issues: Issue[],
  projectName: string,
  llm: LLMClient,
  images?: LLMVisionImage[],
): Promise<HolisticReviewReport | null> {
  if (!fullText || fullText.trim().length < 50) {
    // 太短的文档不值得跑 D0 (合法降级)
    return null;
  }
  // 失败 / parse 失败由调用方 (pipeline.ts) 接住, 写到 report.meta.d0_error
  // — 不要 try/catch 静默吞错 (会"AI 觉得文档无问题"假阴性)
  const hasImages = images && images.length > 0;
  const userPrompt = D0_USER_PROMPT_TEMPLATE(projectName, fullText, layer1Issues)
    + (hasImages
      ? `\n\n# 附图 (${images.length} 张)\n\n文档里嵌入了 ${images.length} 张图,按出现顺序附在 messages 末尾。文本中「[图片1]」「[图片2]」占位标记位置。请通读文+图:\n  - 流程图 / 状态图: 是否覆盖所有分支?\n  - UI 原型: 跟需求文字一致吗?有没有需求里没提到的字段/按钮?\n  - 表格截图: 字段类型/单位是否一致?\n图问题归到对应需求 theme 下, evidence 写「(图片N) 简述」。`
      : "");

  const result = await llm.call<HolisticReviewReport>({
    system: D0_SYSTEM_PROMPT,
    user: userPrompt,
    jsonSchema: { type: "object" },
    temperature: 0,
    maxTokens: 4000,
    // timeout 不再硬编码 — 由 LLMConfig.timeout_ms 决定 (admin/llm 后台可调)。
    // 注: 多模态 (hasImages=true) 时 LLM 耗时通常 2× 起, 配 timeout_ms 时按多模态场景给足。
    retries: 1,
    traceContext: { stage: "d0_holistic" },
    images,
  });

  if (
    !result.json ||
    typeof result.json !== "object" ||
    !Array.isArray((result.json as HolisticReviewReport).themes)
  ) {
    throw new Error("D0_HOLISTIC_INVALID_JSON: LLM 返回非法 JSON 或缺少 themes");
  }
  const report = result.json;
  // LLM 输出 score 则派生 grade
  if (typeof report.score === "number" && !report.grade) {
    report.grade = scoreToGrade(report.score);
  }

  // sanitize: completeness_gaps — 只保留允许的三个值
  const ALLOWED_GAPS = ["项目背景", "干系人", "需求清单"] as const;
  if (!Array.isArray(report.completeness_gaps)) {
    report.completeness_gaps = undefined;
  } else {
    report.completeness_gaps = report.completeness_gaps.filter(
      (g): g is (typeof ALLOWED_GAPS)[number] =>
        ALLOWED_GAPS.includes(g as (typeof ALLOWED_GAPS)[number]),
    );
  }

  // sanitize: adjustment — 必须 number, 超出 ±5 clamp
  if (typeof report.adjustment !== "number") {
    report.adjustment = undefined;
  } else if (report.adjustment > 5 || report.adjustment < -5) {
    console.warn(`[d0_holistic] adjustment ${report.adjustment} 超出 ±5, clamp`);
    report.adjustment = Math.min(5, Math.max(-5, report.adjustment));
  }

  // sanitize: adjustment_reason — 必须 string
  if (typeof report.adjustment_reason !== "string") {
    report.adjustment_reason = undefined;
  }

  // sanitize: 去掉空主题 + 空 items
  report.themes = report.themes
    .filter((t) => t && typeof t.title === "string" && Array.isArray(t.items))
    .map((t) => ({
      ...t,
      items: t.items.filter((i) => i && typeof i.title === "string"),
    }))
    .filter((t) => t.items.length > 0);
  return report;
}
