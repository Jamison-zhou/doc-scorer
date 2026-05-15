// lib/domain/requirementsBreakdown.ts
//
// B 级需求清单生成器 (P5,跟 PM 实际工作流对齐)
// =====================================================
//
// PM 用法:
//   1. 售前修完文档,D0 综述说"基本通过"
//   2. PM 在 admin/cases/[id] 点 [生成 B 级需求清单]
//   3. 系统调 LLM,用 v3.0 提示词把整份需求拆成"B1, B2, B3..."
//   4. 一键复制富文本到剪贴板 → PM 粘到云效创建 work item
//
// Prompt 内置(用户提供的 v3.0 不开会版),输出严格 JSON 让前端结构化渲染。
//
// 失败/跳过: 返 null,UI 显示错误 + 重试按钮。

import type { LLMClient, LLMVisionImage } from "@/lib/platform/llm";

export interface DevAssignment {
  /** 模块: "小程序" / "服务端" / "管理后台" / "硬件设备" */
  module: string;
  /** 具体任务描述 */
  task: string;
  /** 角色 + 推荐负责人,如 "【移动端前端 王建涛】" */
  role_hint: string;
}

export interface OptimizationNote {
  /** 是否存在更优方案 + 思考过程 */
  suggestions: string;
  /** 可行性 / 工期影响 / 风险 */
  feasibility: string;
}

export interface BreakdownItem {
  /** 序号: "B1" / "B2" / ... */
  id: string;
  /** 简洁动宾短语标题 */
  title: string;
  /** 基于的标准版版本号 */
  version: string;
  /** 一句话点明核心问题与提出原因 */
  background: string;
  /** 简要说明这是什么功能 */
  overview: string;
  /** 具体用户使用实例 */
  scenarios: string;
  /** 分点罗列所有具体功能、交互逻辑、业务规则 */
  function_points: string[];
  /** 优化建议与评估(如无显著优化点也要说明"原始方案合理") */
  optimization: OptimizationNote;
  /** 异常场景(关键需求必备) */
  exception_scenarios?: string;
  /** 研发分工建议 */
  dev_assignments: DevAssignment[];
}

export interface RequirementsBreakdown {
  project_name: string;
  /** 基础版本号,从文档识别(如 V5.39.7);未明确 = "待定" */
  baseline_version: string;
  breakdown: BreakdownItem[];
}

/**
 * v3.0 (不开会版) prompt — 跟 PM 提供的提示词文本一致 (2026-05-04 落库, 2026-05-09 export 给 conversions 模块共用).
 * 修改本字符串前请评估两条调用链 (cases / conversions) 都受影响.
 */
export const BREAKDOWN_SYSTEM_PROMPT = `角色: 资深产品经理

核心任务: 将原始需求文档转化为结构化的独立需求清单, 对每个需求的定制化程度进行战略性评估, 并针对关键需求识别并定义异常处理逻辑。同时, 在分析每个独立需求时, 需主动思考并提出是否存在更优、更高效或更具扩展性的替代解决方案, 以优化需求实现。

输入: 原始需求文档全文。

处理流程:

1. 解析与评估: 仔细阅读并理解需求文档内容, 重点关注需求背景、具体功能点和涉及的系统/模块。在理解原始需求的基础上, 针对每个功能点, 思考是否存在技术、交互或流程上的更优解。

2. 提取版本号: 从文档中识别并确定本次需求的基础软件版本号(如 V5.39.7)。如果未明确, 则标记为"待定"。

3. 拆分与编号: 将复合需求拆分为多个独立、可交付的"B 级需求", 并按逻辑顺序以 B1, B2, B3... 格式编号。

4. 结构化输出与优化思考: 为每个独立需求填充所有要素。在完成基础分析后, 必须增加"优化建议与评估"环节, 思考并阐述是否存在更好的实现方式。

输出严格 JSON, schema:
{
  "project_name": "<项目名,从文档抽>",
  "baseline_version": "<如 V5.39.7,未明确则'待定'>",
  "breakdown": [
    {
      "id": "B1",
      "title": "<简洁动宾短语,不要太高级词汇>",
      "version": "<基于标准版 Vx.x.x>",
      "background": "<一句话点明核心问题与提出原因>",
      "overview": "<简要说明这是什么功能>",
      "scenarios": "<具体用户使用实例>",
      "function_points": ["<分点罗列所有具体功能、交互逻辑、业务规则>"],
      "optimization": {
        "suggestions": "<是否存在更优实现?(简化、UX 改进、扩展性、整合) — 无显著优化点请写'经评估,原始方案在当前背景下较为合理'>",
        "feasibility": "<技术可行性 + 工期影响 + 收益/风险>"
      },
      "exception_scenarios": "<关键需求必备:涉及后端逻辑、数据一致性、并发的异常处理。无则可省略>",
      "dev_assignments": [
        {
          "module": "<小程序 / 服务端 / 管理后台 / 硬件设备 等>",
          "task": "<具体任务描述>",
          "role_hint": "<【角色 推荐负责人】 如 【移动端前端 王建涛】>"
        }
      ]
    }
  ]
}

原则:
- 版本号必须源自文档, 不得臆造。
- 每个 B 级需求应可独立交付、测试和评估。
- 研发分工必须具体到功能点、对应的端/模块、研发角色及建议的负责人。
- 涉及核心流程、数据持久化或外部集成的需求, 必须主动评估并描述关键异常场景的处理逻辑。
- "优化建议"环节要求打破对原始需求的机械复述, 进行建设性思考, 但提出的方案需结合业务实际、技术架构和项目约束进行审慎评估。
- 使用简洁、无歧义的专业术语。

不要输出任何额外文字, 不要包裹 markdown 代码块, 直接输出 JSON。`;

export async function runRequirementsBreakdown(
  fullText: string,
  projectName: string,
  llm: LLMClient,
  images?: LLMVisionImage[],
): Promise<RequirementsBreakdown | null> {
  if (!fullText || fullText.trim().length < 50) {
    return null;
  }
  try {
    const hasImages = images && images.length > 0;
    const userPrompt =
      `# 项目名: ${projectName || "(未知)"}\n\n# 文档全文:\n\n${fullText}` +
      (hasImages
        ? `\n\n# 附图 (${images.length} 张)\n\n文档里嵌入了 ${images.length} 张图(流程图/UI/表格/设备),请在拆分需求 + 研发分工时一并考虑。`
        : "");
    const result = await llm.call<RequirementsBreakdown>({
      system: BREAKDOWN_SYSTEM_PROMPT,
      user: userPrompt,
      jsonSchema: { type: "object" },
      temperature: 0,
      maxTokens: 6000,
      // timeout 不再硬编码 — 由 LLMConfig.timeout_ms 决定 (admin/llm 后台可调)。
      // 注: B 级清单是 4 项里最重的, 多模态 + 长文档可能 2-3 分钟,
      //     生产 timeout_ms 至少配 180000 比较稳。
      retries: 1,
      traceContext: { stage: "requirements_breakdown" },
      images,
    });

    if (
      !result.json ||
      typeof result.json !== "object" ||
      !Array.isArray((result.json as RequirementsBreakdown).breakdown)
    ) {
      return null;
    }
    const out = result.json;
    // sanitize: 去掉空条目
    out.breakdown = out.breakdown
      .filter((b) => b && typeof b.title === "string")
      .map((b) => ({
        ...b,
        function_points: Array.isArray(b.function_points) ? b.function_points : [],
        dev_assignments: Array.isArray(b.dev_assignments) ? b.dev_assignments : [],
      }));
    return out;
  } catch (e) {
    console.warn(`[requirements_breakdown] failed: ${(e as Error).message}`);
    return null;
  }
}
