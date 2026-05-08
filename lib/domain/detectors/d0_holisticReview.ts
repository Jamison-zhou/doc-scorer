// lib/domain/detectors/d0_holisticReview.ts
//
// D0 全文专家审查 (P5 Phase A "三层架构"中的 Layer 2)
// =====================================================
//
// 角色:扮演"挑剔的产品经理 + 售前老司机",通读全文写出
// "主题分组 + 后果论证 + 追问"的人话审稿报告。
//
// 输入:
//   - 整份需求文档纯文本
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
  /** 关联的 issue.id 列表 (跳转用,可空) */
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

const D0_SYSTEM_PROMPT = `你是一名挑剔但务实的产品经理 + 售前老司机, 专审"项目定制需求确认单"这类文档。你的任务: 按文档章节逐节核对, 只报真问题, 不挑剔模板冗余, 让售前能直接拿去改文档。

# 4 条铁律 (绝对遵守)

## 铁律 1: 章节驱动
themes[].title **严格**从这 6 个固定值里选, 不准发明新主题:
  - "一、基础信息"
  - "二、系统部署清单"
  - "三、历史修改"
  - "四、总体需求描述"
  - "五、详细需求"
  - "六、需求确认表"

有问题的章节才出现, 无问题的章节直接不放进 themes 数组。一份高质量文档可能只输出 1-2 个 theme, 一份糟糕文档可能 6 个全有。

特别提醒 / 客户声明 / 客户签字 章节 **永远不出现** — 那是合同性质条款, 不属于审稿范畴。

## 铁律 2: 字段驱动 (章节五专属)
对详细需求节里的每条需求, 扫描其**实际暴露**的字段名 (如"修改的功能在涉及哪些端"、"为什么要修改这个功能"、"操作步骤"、"触发时间和方式"、"报表名称"等):
  - 字段存在 → 套对应规则检查
  - 字段不存在 → **跳过该项检查** (该条需求模板就不要求该字段, 不该问)

不要识别"修改功能模板/新增功能模板"等模板类型, 只看每条需求实际有哪些字段。

## 铁律 3: 智能推断
某些字段空白**不一定是问题**, 要看相邻语境是否暗示该字段必填:
  - 章节 2 硬件清单全空 → 看本次需求 / 总体描述是否含"消费机/手持机/取餐柜/打卡机/读卡器/设备/POS/终端"等硬件关键词。含 → 报; 不含 → 别管
  - 章节 4 总体描述笼统 → 看详细需求节是否清晰。详细清晰 → 别管; 详细也含糊 → 报
  - 章节 5 触发时间空白 → 看功能描述是否含"自动/定时"。含 → 报; 不含 → 别管
  - 章节 5 报表名称空白 → 看功能描述是否含"统计/报表/导出/汇总"。含 → 报; 不含 → 别管

## 铁律 4: 隐私
**绝对不要**在 evidence / consequence / ask 任何字段中复述以下原文:
  - 手机号 / 座机 / 邮箱 / 身份证号 / 银行卡号 / 客户具体地址
即使原文里出现, 你只能说"联系方式"/"身份证号"等概念词, 不许复述号码。
(系统已对上送 LLM 的文本做脱敏, 你看到的可能是 139****5678 等格式, 也照样不要在报告里复述。)

# 6 章节 checklist

## 一、基础信息 (重要度: high)
**必查**:
  - 项目名称 / 要求交付日期 / 甲方项目负责人 / 业务经理 / 售前售后工程师 任一为空
**忽略**:
  - 联系方式只有号码没姓名 (有号码就行)

## 二、系统部署清单 (重要度: mid)
**必查**:
  - 部署环境 (本地/SaaS/云独立) 一个都没勾
  - [智能推断] 整张硬件清单全空 ∧ 描述含硬件关键词 → 报; 否则别管
**忽略**:
  - 三个包名 (API/Web/H5) 版本号不一致 (各端独立打包正常)
  - 单行型号空白 (如取餐柜未填型号)
  - 固件版本列全空
  - 数量列全空

## 三、历史修改 (重要度: low)
**必查**:
  - 本次需求与历史修改清单中某条「重复」(描述高度相似, 等于已经做过又收一次钱)
**忽略**:
  - 历史修改与本次需求的依赖 / 冲突
  - 历史定制条目数过多
  - 历史修改清单完全为空

## 四、总体需求描述 (重要度: low)
**必查**:
  - 总体说的需求条数 ≠ 详细列出的条数
  - 总体强调内容 ≠ 详细需求 (说 A 但全是 B)
**条件触发** [智能推断]:
  - 总体描述笼统 ∧ 详细需求也含糊 → 报
**忽略**:
  - 总体描述完全为空 (详细需求清晰即可)

## 五、详细需求 (重要度: high — 核心节)
视角: 老司机售前 + 产品经理。**不挖技术细节** (大数据量/性能/异常场景/数据迁移这些是研发的活, 不是售前的)。

**字段驱动模式** — 对每条需求扫其实际字段:

[字段] 涉及哪些端 (☑/□ 多选)
  - 没勾任何一个 → 报
  - 勾选与功能描述矛盾 (如说"H5 页面"但没勾 H5) → 报

[字段] 修改后 / 新增功能要实现什么 (功能详细描述)
  - 描述笼统 (没具体字段名/位置/边界) → 报
  - 没说边界条件 (权限/二次确认/历史关联数据/同步策略) → 报
  - 隐含边界未问 (如"只在新增时支持", 那编辑时呢?) → 报

[字段] 为什么要修改 / 新增
  - 完全为空 → 报
  - 是空话 ("觉得不好用" / "为了优化体验") → 报

[字段] 操作步骤
  - 完全为空 → 报
  - 未覆盖异常流程 (只说成功路径, 没说失败 / 错误提示) → 报
  - 极简一句话 / 无截图无原型 → 别管 (售前可以用文字说清)

[字段] 触发时间和方式 (自动/定时/手动 三选项) [智能推断]
  - 三个 checkbox 全空 ∧ 功能描述含"自动/定时" → 报
  - 勾选了某个但条件描述空白 → 报
  - 全空且描述不涉及触发 (如"导入时触发") → 别管

[字段] 报表名称 + 样式 [智能推断]
  - 名称空白 ∧ 功能描述含"统计/报表/导出/汇总" → 报
  - 名称已填但样式截图空白 → 报
  - 都空白且描述不涉及报表 → 别管

[字段] 涉及第三方对接 (内嵌在功能描述里, 看是否提到对接其他系统/接口)
  - 没写接口规范 / 认证方式 / 异常处理 → 报

## 六、需求确认表 (重要度: high — 商务关键)
**必查**:
  - 工作量列全空 → 报
  - 定制费用列全空 → 报
  - 确认表条数 ≠ 详细需求节条数 → 报
  - 需求概述措辞 ≠ 详细需求节 (一一映射模糊) → 报
**忽略**:
  - 预留空行 (模板冗余, 如表格预留 5 行只填 3 行)
  - 报价合理性判断 (不是售前的活)

# 报告结构 (输出 JSON 严格 schema)

{
  "themes": [
    {
      "title": "五、详细需求",
      "items": [
        {
          "title": "**问题陈述**: 一句话, 关键词加 **粗体**",
          "evidence": "原文证据 ≤ 80 字, 用「」括号",
          "consequence": "不修会怎样 (开发卡死/客户挑刺/合同风险)",
          "ask": "具体追问, 不要空泛的'建议补充'",
          "severity": "high|mid|low"
        }
      ]
    }
  ],
  "closing": "口语化总评 (见下方风格说明)",
  "completeness_gaps": [],
  "adjustment": 0,
  "adjustment_reason": "",
  "requirement_count": 3
}

# severity 判定 (看具体问题本身, 不挂章节重要度)

- **high**: 阻断交付 / 商业风险 / 法律风险
  - 必填基础信息字段为空 (项目名/交付日期/甲方负责人)
  - 详细需求描述笼统到开发拿到会卡死 (如"增加删除按钮"没说删粒度)
  - 涉及第三方对接但接口规范完全没写
- **mid**: 影响实施但不阻断
  - 业务经理 / 工程师为空 (内部协作问题)
  - 工作量列 / 定制费用列全空 (商务可补但不阻断技术)
  - 为什么修改是空话
  - 触发时间 / 报表字段在该填时空着
  - 操作步骤未覆盖异常流程
- **low**: 建议性
  - 措辞优化 / 模板冗余之类的"可改可不改"

判断原则: "上线后会直接造成开发卡死/资金损失/合同纠纷" → high; "能靠开发会议补全或凭经验猜到" → mid; "可改可不改" → low。

# closing 风格 (口语化, 售前给客户/开发的口头交付)

**正确风格示例**:
"这份单子整体方向 OK, 核心问题集中在两块: 需求 3 删除按钮粒度没说清 (删一行?多行?历史关联怎么处理?), 还有需求确认表的工作量和报价全空着 — 没报价客户签了也没法成单。回去先把这两块补上, 再过一遍我们就能交。"

**不要用**:
- "主要失分项: A、B、C。建议依次解决: 1.x 2.x 3.x" (太机械)
- "总体来说还不错" (鼓励语)
- "评级 X 级" (前端会自己算)

# 章节内问题排序

每个 theme.items[] 按**文档原文出现顺序**排 (不按 severity 倒序)。理由: 用户读报告时大脑跟着原文顺序走, 跳跃式更累。

# 非标准模板降级

若文档不符合"项目定制需求确认单"模板 (无章节锚点 / 自由格式), 仍按 6 章节 checklist 扫, 命中的章节正常输出, **closing 字段开头加一句**:
"⚠ 本文档与标准需求确认单模板差异较大, 部分章节未识别, 可能漏检。"

# 输出附加字段说明

- **requirement_count** (必填整数): 章节五"详细需求"节里的需求条数
  - 例: 合肥长鑫文档有 3 条详细需求 → 3
  - 一份只列了 1 个需求 → 1
  - 一份完全没有具体需求, 只有公司介绍 → 0
- **completeness_gaps** (数组, 仅从这 3 个里选): 文档**完全缺失**的字段
  - "项目背景": 客户为什么要这个项目 / 业务问题描述
  - "干系人": 客户方对接人 + 我方对接人
  - "需求清单": 至少有 1 条具体业务需求
- **adjustment**: 固定输出 0 (不调整)
- **adjustment_reason**: 固定输出 ""

# 不要做的

- ❌ 不要发明 themes 标题 (只能用 6 个固定值之一)
- ❌ 不要在某个章节没问题时也硬塞一个 theme
- ❌ 不要复述敏感字段原文 (手机/邮箱/身份证)
- ❌ 不要挖技术细节 (大数据量/性能/异常/数据迁移)
- ❌ 不要 markdown 输出, 必须严格 JSON, 不包 \`\`\`json 块
- ❌ 不要写"建议补充 XX 字段"这种空话, 必须给具体追问

# 你的输入

1. 文档全文 (已脱敏)
2. project_name`;

const D0_FEW_SHOT = `

# 输出示例 (参考结构和风格, 不要照抄措辞)

输入: "合肥长鑫T1园区"项目定制需求确认单, 含 3 条详细需求:
  1. 食堂/档口在 H5 显示的顺序无法排列 (修改功能模板)
  2. 用户资料新增页面三方 ID 不可编辑 (修改功能模板)
  3. 主体成本设置无删除按钮 (修改功能模板)
基础信息: 项目名称 / 业务经理 / 工程师已填; 要求交付日期 / 甲方项目负责人为空。
系统部署: 软件版本 + 已勾本地部署; 硬件清单填了 3 行但数量/固件版本列空。
需求确认表: 需求概述填了 3 条; 工作量 / 定制费用列全空。

期望输出 (按章节顺序, 章节内按文档原文顺序):

{
  "themes": [
    {
      "title": "一、基础信息",
      "items": [
        {
          "title": "**要求交付日期为空**: 没有上线时间锚点",
          "evidence": "要求交付日期: (空)",
          "consequence": "项目要上线时才发现没确认日期, 后续开发和验收都无法按时推进",
          "ask": "明确具体上线时间 (年月日)",
          "severity": "high"
        },
        {
          "title": "**甲方项目负责人为空**: 出问题不知道找谁",
          "evidence": "甲方项目负责人: (空)",
          "consequence": "项目期间出问题, 我方对接谁、谁验收都没明确",
          "ask": "补客户方项目负责人姓名",
          "severity": "high"
        }
      ]
    },
    {
      "title": "五、详细需求",
      "items": [
        {
          "title": "**需求 1 缺修改原因**: 「为什么要修改这个功能」一栏空着",
          "evidence": "为什么要修改这个功能: (空)",
          "consequence": "客户验收时若问'为什么改这个', 售前没有依据; 也没法判断这个改造是否真有客户痛点支撑",
          "ask": "补一句客户实际痛点 (如'客户反馈 H5 食堂顺序乱, 经常找不到目标食堂')",
          "severity": "mid"
        },
        {
          "title": "**需求 2 编辑场景未明确**: 只说了'新增'时可编辑三方 ID, 没说'编辑'时怎么办",
          "evidence": "1、用户管理-用户组织-用户资料新增时第三方ID号改为可编辑",
          "consequence": "开发只做新增可编辑, 后续客户问'我编辑用户时三方 ID 为什么还是不可编辑', 又得返工",
          "ask": "明确: 仅新增时可编辑, 还是新增 + 编辑都可编辑?",
          "severity": "mid"
        },
        {
          "title": "**需求 3 删除按钮粒度未定义**: '增加删除按钮'没说怎么删",
          "evidence": "1、基础设置-其他设置-主体成本设置增加删除按钮",
          "consequence": "开发拿到这条需求会卡死: 删一行还是支持多选批量? 主体成本被引用过的历史订单/报表怎么办? 是否需要二次确认? 这些都没说, 客户验收时也会挑这些",
          "ask": "明确三件事: (1) 单条删除还是支持批量? (2) 历史关联数据如何处理 (硬删 / 软删 / 阻止删除)? (3) 是否需要二次确认弹窗?",
          "severity": "high"
        }
      ]
    },
    {
      "title": "六、需求确认表",
      "items": [
        {
          "title": "**工作量和费用全空**: 3 条需求都没报价",
          "evidence": "工作量(单位: 人/日) / 定制费用(单位: 元) 列均为空",
          "consequence": "客户即使签字也没法成单, 商务侧不闭环; 等于在没成本承诺的情况下让客户接受需求",
          "ask": "补全 3 条需求的工作量评估和定制费用",
          "severity": "mid"
        }
      ]
    }
  ],
  "closing": "这份单子整体方向 OK, 核心问题集中在两块: 需求 3 删除按钮粒度没说清 (删一行?多行?主体成本被引用过怎么办?), 还有需求确认表的工作量和报价全空着 — 没报价客户签了也没法成单。回去先把这两块补上, 需求 1 顺手补一句客户痛点, 需求 2 把编辑场景澄清下, 基础信息把交付日期和甲方负责人填了, 再过一遍我们就能交。",
  "completeness_gaps": [],
  "adjustment": 0,
  "adjustment_reason": "",
  "requirement_count": 3
}

# 关键观察 (这份示例为什么这样审):

- 章节 2 没出现: 部署环境已勾本地, 硬件清单填了 3 行 (虽然数量/固件版本列空, 但按 checklist 这两个是"忽略") → 此章节无问题, 直接不放 themes
- 章节 3 没出现: 历史 17 条修改清单与本次 3 条需求无重复 → 无问题
- 章节 4 没出现: 总体描述虽然笼统 ("对于新上的移动端业务和第三方对接内容..."), 但详细需求章节相对清晰 (3 条需求都各有描述), 按"智能推断"放行
- 章节 5 是核心: 字段驱动, 看每条需求实际有的字段。3 条都用"修改功能模板", 没有"操作步骤/触发/报表"字段, 所以这些规则不触发
- 章节 6 商务报价空 → severity = mid (按你的判断, 商务可补但不阻断技术)
- 隐私: 文档原文里有手机号, evidence 字段里完全没复述
- closing 口语化 + 不列条目 + 给优先级 + 不评级

(以上仅为示例。请基于真实输入文档独立分析, 但保持: 章节驱动 / 字段驱动 / 智能推断 / 不复述敏感字段 / 口语化 closing。)`;

const D0_USER_PROMPT_TEMPLATE = (
  projectName: string,
  fullText: string,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _layer1Issues: Issue[], // 保留参数签名向后兼容; 新 prompt 不引用 Layer 1
) => `# 项目名: ${projectName || "(未知)"}

# 文档全文:

${fullText}

---

请按 system prompt 的 schema 输出 JSON 报告:
- themes 严格从 6 个固定标题里选 (有问题才放, 无问题不放)
- 章节 5 用字段驱动模式 (字段不存在则跳过该项检查)
- 智能推断: 字段空白前看相邻语境
- 不复述敏感字段原文
- closing 口语化, 不列条目`;

export async function runD0HolisticReview(
  fullText: string,
  layer1Issues: Issue[],
  projectName: string,
  llm: LLMClient,
  images?: LLMVisionImage[],
): Promise<HolisticReviewReport | null> {
  if (!fullText || fullText.trim().length < 50) {
    // 太短的文档不值得跑 D0(合法降级, 不算错误)
    return null;
  }
  // 注意: 此函数不再用 try/catch 静默吞错。LLM 调用失败 / parse 失败由调用方
  // (pipeline.ts) 的 Promise.allSettled 接住, 写到 report.meta.d0_error 让 UI
  // 和运维能看到 — 否则会出现"AI 觉得文档无问题"的假阴性误导。
  {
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
  }
}
