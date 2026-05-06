// lib/domain/detectors/d0_holisticReview.ts
//
// D0 全文专家审查 (P5 Phase A "三层架构"中的 Layer 2)
// =====================================================
//
// 角色:扮演"挑剔的产品经理 + 售前老司机",通读全文 + Layer 1 (D1~D10) 输出的
// issue 列表,综合写出"主题分组 + 后果论证 + 追问"的人话审稿报告。
//
// 输入:
//   - 整份需求文档纯文本
//   - Layer 1 issues (D1~D10 已检出的细粒度问题)
//   - project_name (用于报告抬头)
//
// 输出:HolisticReviewReport
//   - themes: 4-6 个主题分组 (基础信息 / 描述模糊 / 跨章节 / 商业风险 ...)
//   - 每条 item: { title, evidence?, consequence?, ask?, severity?, emphasis? }
//   - closing: 总评一句话
//
// Prompt 风格要求:
//   - 锐利、不留余地("文不对题"/"万恶之源"/"会让财务崩溃")
//   - 必须给出"后果"和"追问",不要写空泛的"建议"
//   - 用人话,不要程序员行话(actor/trigger/platforms[] 这种被禁)
//   - 主题数自由 (4~6),按文档实际分布
//
// few-shot 用真实 DeepSeek 对绍兴京华 + 国电南瑞两份 docx 的审稿做种子。
// (内联在常量里,长但稳定。如果 prompt 太长可拆到独立文件。)

import type { LLMClient, LLMVisionImage } from "@/lib/platform/llm";
import type { Issue } from "../types";

export interface ReviewItem {
  /** 问题陈述 (一句话, 加粗的关键词用 **粗体** 标注) */
  title: string;
  /** 原文证据片段 (引用,可空) */
  evidence?: string;
  /** 不修复的后果 (可空, 但强烈鼓励填) */
  consequence?: string;
  /** 给出的具体追问 / 要明确的事项 (可空) */
  ask?: string;
  /** 严重度 (high=红 / mid=橙 / low=灰),驱动 UI 颜色 */
  severity?: "high" | "mid" | "low";
  /** 关联到 Layer 1 D1~D10 issue.id 列表 (跳转用,可空) */
  anchor_issue_ids?: string[];
}

export interface ReviewTheme {
  /** 主题标题, 推荐用「一、xxx」「二、xxx」形式 */
  title: string;
  /** 该主题下的 1~N 条问题 */
  items: ReviewItem[];
}

export interface HolisticReviewReport {
  themes: ReviewTheme[];
  /** 总评一段话 (自由叙述, 锐利风格, 可空) */
  closing?: string;
  /** 文档完全缺失的必填字段列表。只认 ["项目背景", "干系人", "需求清单"] 三个值。 */
  completeness_gaps?: string[];
  /** LLM 对公式基础分的小幅调整, 整数 -5..5。0 表示完全同意公式。 */
  adjustment?: number;
  /** adjustment 的一句话理由 (< 30 字) */
  adjustment_reason?: string;
  /**
   * 文档中识别到的独立需求条目数 (≥ 0)。
   * 这是评分公式 WDD = penalty / N 的分母。LLM 必须显式输出, 不要让前端从 theme 标题
   * 用正则猜 — 历史回归证明 7/12 case 正则匹配失败导致 N=1 把分数全压成 D。
   *
   * 计数规则: 只数"具体业务功能 / 报表 / 流程"这类需求, 不要算
   * "基础信息缺失" / "技术与交付风险" / "跨需求全局问题" 这种元主题。
   * 例: 一份"打卡时间统计 / 考勤班次 / 餐次报表 / 转卡 / 组织赋值"的 docx → 5。
   */
  requirement_count?: number;
  /**
   * @deprecated 旧字段, 保留向后兼容。新评分由 lib/domain/scoring.ts computeScore() 计算。
   * LLM 如果输出了 score 字段 (0-100),由 scoreToGrade 转换成等级
   */
  score?: number;
  /**
   * @deprecated 旧字段, 保留向后兼容。新评分由 lib/domain/scoring.ts computeScore() 计算。
   * A/B/C/D 等级 (由 scoreToGrade 导出或 LLM 直接给出)
   */
  grade?: "A" | "B" | "C" | "D";
  /** prompt 模型,用于追溯 */
  model?: string;
}

/**
 * 将 0-100 分转换为 A/B/C/D 等级。
 * A ≥ 90 / B 75-89 / C 60-74 / D < 60
 */
export function scoreToGrade(score: number): "A" | "B" | "C" | "D" {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  return "D";
}

const D0_SYSTEM_PROMPT = `你是一名挑剔的产品经理 + 售前老司机, 专门审"项目定制需求确认单"这类文档。你的任务:通读整份需求 + 系统已经识别的若干"事实问题",综合写出一份让售前能直接拿去改文档的"专家审稿报告"。

# 报告结构 (必须严格遵守)

输出 JSON, 顶层 schema:
{
  "themes": [
    {
      "title": "一、基础信息缺失",
      "items": [
        {
          "title": "**交付日期为空**: 「要求交付日期:月日」, 月和日都是空白",
          "evidence": "要求交付日期:月日",
          "consequence": "无效日期, 后续开发和验收都无法按时推进",
          "ask": "明确具体的上线时间锚点 (年月日)",
          "severity": "high"
        }
      ]
    }
  ],
  "closing": "主要失分项: A、B、C。建议依次解决: 1. xxx 2. xxx 3. xxx",
  "completeness_gaps": [],
  "adjustment": 0,
  "adjustment_reason": "",
  "requirement_count": 5
}

# 主题分组规则 (重要 — 严格遵守)

主题题目用「一、二、三、...」开头。**每个独立需求必须单独成一个主题**,不要把多个需求的问题揉在"需求描述模糊"一个 theme 下。

标准结构:

  一、基础信息缺失              ← 跨需求的元信息 (交付日期 / 联系方式 / 签字栏 / 硬件清单 / 历史定制说明)
  二、需求 1: <第一个需求名>     ← 每个需求一个 theme,标题必须含序号 + 真实需求名
  三、需求 2: <第二个需求名>
  四、需求 N: <第 N 个需求名>
  ...
  N+1、跨需求/全局性问题       ← 字段定义冲突 / 报表只列名不列内容 / 同术语含义反转 / 数据联动未说
  N+2、技术与交付风险          ← 工作量空 / 报价空 / 替代流程缺失 / 商业后果

如果某个需求写得很完整、没什么问题, 也要为它出一个 theme, items 里写 1 条 "描述基本完整, 仅 X 处可优化" 这种。**绝对不要**把 3 个不同需求的问题都丢在一个"需求描述模糊"主题里 — 那样售前不知道哪条问题对应哪个需求。

如果文档只有一个需求, 那就只有"基础信息 / 需求 1: xxx / 全局/风险"3-4 个 theme。

主题数随文档真实需求数变, 不强求固定数量。

# 单条 item 写作规则 (重要)

- title 必须**一句话陈述问题**, 把最重要的关键词用 \\\`**粗体**\\\` 标注 (markdown 风格)。例如 "**文不对题**: 需求叫「修改订单退款逻辑」, 但描述只在加审批"
- evidence 引用文档原文 (短, ≤ 80 字), 不要复述大段
- consequence 必须说清"不修会怎样" — 用商业/技术后果论证 (例: "会让财务崩溃" / "签字 = 接受无底洞成本")
- ask 给出**具体追问**, 不要空泛的"建议补充" (例: "明确这个'等'字穷举哪些操作类型: 删除、导入、批量补贴...")
- severity:
  - high: **完全缺失**基础信息（字段根本没写）、文不对题、术语含义反转/自相矛盾、失败处理空白、商业后果严重（如资金/合同风险）
  - mid:  基础信息**不完整**（有但缺细节, 如日期有月日缺年份、联系方式只写"微信"未写号码）、描述模糊但能猜、边界条件不全、性能未考虑
  - low:  排版 / 字段定义重叠 / 锦上添花的追问
  - 判断原则: 如果"留白"会在上线后直接造成资金损失/合同纠纷/功能无法实现 → high；如果能靠开发会议补全或凭经验猜到 → mid

# 写作风格

- **陈述事实, 不批判不鼓励**: 用"交付日期缺失"而非"交付日期很遗憾没有填写"
- **锐利**: "文不对题"、"万恶之源"、"会让财务崩溃"、"严重的歧义" — 不留余地
- 用**人话**: 不要"actor/trigger/platforms[]/optionalChain" 这种行话, 售前看不懂
- 引用文档原文要带「」括号
- **不要用"总体来说"开头**, 不要写"还不错"等鼓励语
- closing 写一段自由叙述的总评 (锐利风格, 不留余地)。需指出主要失分项, 并按优先级给出建议。**不需要**写"评级 X 级"开头。

# 你拿到的输入会包括

1. 文档全文
2. project_name
3. Layer 1 (D1~D10) 已经识别的细粒度问题列表 (作为"事实证据池", 你可以引用、忽略或扩展)

你不必用 Layer 1 的所有 issue。Layer 1 是事实层, 你是综述层 — 综合判断哪些值得纳入综述, 重新编排为人话主题。也允许识别 Layer 1 没看到的问题 (例如跨章节字段定义冲突)。

# 不要做的

- 不要写"建议补充XX字段" 这种空话, 必须给具体追问
- 不要 1:1 复述 Layer 1 issue, 综述要有更高视角
- 不要硬塞主题, 该 4 类就 4 类
- 不要 markdown 输出 — 输出**严格 JSON** (顶层 themes/closing), 包在 \`\`\`json 块外

此外, 必须额外输出**四个**结构化 JSON 字段 (评分系统强依赖, 缺一不可):

- requirement_count: 整数, **必填且 ≥ 1** (除非文档完全没有任何业务需求)
  这是文档中识别到的"独立业务需求"数量, 用来算评分公式的分母。
  **计数规则** (严格遵守):
  - 只数 "具体业务功能 / 报表 / 流程 / 模块" 这类真实需求
  - **不要**算这些元主题: "基础信息缺失" / "技术与交付风险" / "跨需求/全局问题" / "商业风险"
  - 例 1: 一份 docx 写了 "打卡时间统计 / 考勤班次 / 餐次报表 / 转卡 / 组织赋值" 5 个功能 → requirement_count = 5
  - 例 2: 一份 docx 只写了 "用户登录" 一个功能 → requirement_count = 1
  - 例 3: 一份完全没有具体功能描述、只有公司介绍的 docx → requirement_count = 0
  **重要**: 即便你的 themes 标题没用 "需求 N:" 前缀, 也必须按上述规则数清楚。
  历史回归发现: theme 标题不规范导致前端正则匹配失败, 评分被压成 D — 这个字段就是修这个 bug 的。

- completeness_gaps: 数组, 列出文档**完全缺失**的字段名
  必须从 ["项目背景", "干系人", "需求清单"] 中选, 凑不上的不要硬塞别的字段名
  - 项目背景: 客户为什么要这个项目 / 业务问题描述
  - 干系人: 客户方对接人 + 我方对接人 (PM/销售/技术)
  - 需求清单: 至少有 1 条具体业务需求 (即 requirement_count ≥ 1)

- adjustment: 整数, 范围 -5 到 +5
  对公式给出的基础分做小幅调整。-5 表示"虽然 issue 不多但通篇空洞,我直觉应该扣更多",
  +5 表示"虽然 issue 看起来多但主线设计扎实,值得加分"。0 表示完全同意公式

- adjustment_reason: 一句话(< 30 字), 说明 adjustment 的理由
  例: "全文偏空, 章节只有标题没有内容" 或 "issue 集中在边界条件追问, 主线无硬伤"`;

const D0_FEW_SHOT = `

# 输出示例 (参考这种风格 + 锐利度, 不要照抄措辞)

输入: 一份"绍兴京华激光智慧园区项目"需求 docx, 含 9 条需求 (打卡时间统计 / 考勤班次 / 餐次报表 / 转卡 / 组织赋值 ...)

期望输出 (节选):

{
  "themes": [
    {
      "title": "一、基础信息缺失",
      "items": [
        {
          "title": "**交付日期为空**: 「要求交付日期」一栏没填",
          "consequence": "项目必须上线时就绪, 没交付日期, 后续开发和验收都无法按时推进",
          "ask": "明确具体上线时间锚点 (年月日)",
          "severity": "high"
        },
        {
          "title": "**甲方联系方式模糊**: 只写了「微信」, 没具体账号",
          "consequence": "紧急情况无法直接联系",
          "ask": "补充微信号 / 手机号",
          "severity": "mid"
        }
      ]
    },
    {
      "title": "二、核心需求描述不清 (问题最集中)",
      "items": [
        {
          "title": "**三张报表关系混乱**: 文档出现 4 个报表名, 但「需求列表」和「签字栏」只列了 3 个",
          "evidence": "【打卡时间统计表】、【考勤班次统计表】、【考勤餐次统计表】和【员工就餐情况表】",
          "consequence": "究竟是 3 张还是 4 张报表? 数据流向不清, 强依赖关系会反咬开发进度",
          "ask": "明确报表数量, 厘清【考勤班次统计表】是不是其他报表的基础",
          "severity": "high"
        },
        {
          "title": "**「AB减」定义自相矛盾**: 同一个术语在两段里有两种相反含义",
          "evidence": "前文「8 点上班 23 点下班为 AB-1」=超 8 小时; 后文「AB-1 = 提前一小时离开」=少 1 小时",
          "consequence": "同一术语不能有两种相反含义, 开发拿到根本没法做",
          "ask": "二选一并改写所有引用",
          "severity": "high"
        }
      ]
    },
    {
      "title": "三、技术与交付风险未评估",
      "items": [
        {
          "title": "**工作量和费用为空**: 三张高复杂度报表, 工作量 / 定制费用都没填",
          "consequence": "直接签字意味着接受无底洞成本风险",
          "ask": "至少给一个工作量上限 + 费用区间, 否则不能签",
          "severity": "high"
        }
      ]
    }
  ],
  "closing": "主要失分项: 术语含义反转、报表数量矛盾、工作量空白。建议依次解决: 1. 统一「AB减」定义并改写全部引用 2. 明确报表数量及联动关系 3. 补填工作量上限和费用区间",
  "completeness_gaps": ["干系人"],
  "adjustment": -2,
  "adjustment_reason": "全文结构松散, 多处章节只有标题没有实质内容",
  "requirement_count": 9
}

(以上是输出示例, 不要照抄措辞。请基于真实输入文档独立分析, 但保持锐利风格 + JSON 严格结构。)`;

const D0_USER_PROMPT_TEMPLATE = (
  projectName: string,
  fullText: string,
  layer1Issues: Issue[],
) => `# 项目名: ${projectName || "(未知)"}

# Layer 1 (D1~D10) 已识别的细粒度问题 (${layer1Issues.length} 条, 作为事实证据池):

${
  layer1Issues.length === 0
    ? "(Layer 1 没找到细粒度问题 — 可能文档很短或 detector 失败, 你完全靠通读判断)"
    : layer1Issues
        .slice(0, 80) // 防止 prompt 爆炸,只取前 80 条
        .map(
          (i, idx) =>
            `${idx + 1}. [${i.severity.toUpperCase()} · ${i.detector}] ${i.message}${
              i.evidence ? ` // 原文: 「${i.evidence.slice(0, 60)}」` : ""
            }`,
        )
        .join("\n")
}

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
    // 太短的文档不值得跑 D0
    return null;
  }
  try {
    const hasImages = images && images.length > 0;
    const userPrompt = D0_USER_PROMPT_TEMPLATE(projectName, fullText, layer1Issues)
      + (hasImages
        ? `\n\n# 附图 (${images.length} 张)\n\n文档里嵌入了 ${images.length} 张图,按出现顺序附在 messages 末尾。文本中的「[图片1]」「[图片2]」占位标记了它们在文档中的位置。请通读文+图,识别:\n  - 流程图 / 状态图: 是否覆盖所有分支(失败/异常路径)?节点是否有定义?\n  - UI 原型 / 截图: 是否跟需求文字一致?有没有需求里没提到的字段/按钮?\n  - 表格截图: 字段类型/单位是否一致?是否有未说明的列?\n  - 设备照片: 型号/接口是否清晰可识别?\n图问题也归到对应的需求 theme 下,evidence 里写「(图片N) ...简述...」`
        : "");
    const result = await llm.call<HolisticReviewReport>({
      system: D0_SYSTEM_PROMPT + D0_FEW_SHOT,
      user: userPrompt,
      jsonSchema: { type: "object" },
      temperature: 0,
      maxTokens: 4000,
      timeout: hasImages ? 120_000 : 60_000, // 多模态更慢,放宽 timeout
      retries: 1,
      traceContext: { stage: "d0_holistic" },
      images, // P5 Phase A 多模态: 把 docx 抽出的图传给 vision LLM
    });

    if (
      !result.json ||
      typeof result.json !== "object" ||
      !Array.isArray((result.json as HolisticReviewReport).themes)
    ) {
      return null;
    }
    const report = result.json;
    // 如果 LLM 输出了 score 字段, 派生 grade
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

    // sanitize: adjustment — 必须是 number; 超出 ±5 则 clamp
    if (typeof report.adjustment !== "number") {
      report.adjustment = undefined;
    } else if (report.adjustment > 5 || report.adjustment < -5) {
      console.warn(
        `[d0_holistic] adjustment ${report.adjustment} 超出 ±5 范围, 已 clamp`,
      );
      report.adjustment = Math.min(5, Math.max(-5, report.adjustment));
    }

    // sanitize: adjustment_reason — 必须是 string
    if (typeof report.adjustment_reason !== "string") {
      report.adjustment_reason = undefined;
    }

    // 简单 sanitize: 去掉空主题 + 空 items
    report.themes = report.themes
      .filter((t) => t && typeof t.title === "string" && Array.isArray(t.items))
      .map((t) => ({
        ...t,
        items: t.items.filter((i) => i && typeof i.title === "string"),
      }))
      .filter((t) => t.items.length > 0);
    return report;
  } catch (e) {
    // D0 失败不阻断主流程,只 warn
    console.warn(`[d0_holistic] failed: ${(e as Error).message}`);
    return null;
  }
}
