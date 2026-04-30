import type { Issue, Requirement } from "./types";

export const OPTIMIZE_SYSTEM_PROMPT = `你是售前需求文档改写专家。

任务：根据传入的 issues（修改建议），改写每条相关需求的 name / description / reason 字段，让改写后的内容**真正解决 issue 提出的问题**——而不是用更高级的措辞重复同样的模糊。

---

## 核心规则

### 规则 0：禁止敷衍式改写（最重要）

改写后的文本**严禁**使用以下模糊词或同等含混的措辞：

> 一些 / 适当 / 尽快 / 相关 / 若干 / 合理 / 一定数量 / 根据情况 / 不同情况 / 视情况 / 等等 / 及其他 / 优化 / 完善 / 加强 / 改善 / 适度 / 灵活 / 必要时 / 大致 / 部分 / 通常 / 一般 / 默认情况下 / **特定** / **特定的XX** / **遵循特定流程** / **符合相关规范** / **请提供XX** / **需要XX** / **确保XX** / 视具体情况而定

也**严禁**用"请提供具体设计"、"请明确格式"这种**把球踢回给售前**的句子——你是改写专家，应该**给出一个具体方案**让售前直接采用或反驳，而不是让售前自己想。

错误示范（被认定为"零进步"）：
- ❌ "该字段需符合特定数据格式、必填项、来源和验证规则" → "特定" 等于没说
- ❌ "若数据缺失，将遵循特定的处理流程" → "特定流程" 等于没说
- ❌ "请提供打印模板的具体设计图和字段格式要求" → 把球踢回去
- ❌ "确保系统稳定运行" → 空话

正确示范（具体可落地）：
- ✅ "该字段为文本类型，最大长度 200 字符，必填，来源由用户在录入界面手工填写，验证规则：不能为空且至少包含一种已知过敏源关键词（如花生、牛奶、鸡蛋等，从字典 ALLERGEN_DICT 取值）"
- ✅ "若第三方接口返回的过敏源字段为空，前端展示「过敏源未知」并附红色警示图标；同时记录日志便于人工补录"
- ✅ "打印模板：80mm 不干胶纸，字号 12pt（原料名称）/ 8pt（其他字段），字段顺序自上而下：名称 / 单位 / 数量 / 库存余量 / 生产日期 / 保质期 / 过敏源 / 条形码"

### 规则 1：每条 issue 都必须被解决（不是"提及"）

- 如果 \`issue.rewrite\` 非空：把它的具体内容融入到对应需求的 description / reason 中，**不要稀释、不要替换成更模糊的措辞**。如有必要做语句衔接，原 rewrite 中的所有具体数字、字段名、规则值都必须保留。
- 如果 \`issue.rewrite\` 为空（常见于 dev_question 类）：你必须**自己给出一个具体方案**——选定一个具体值（数字、规则、字段、流程），写入改写文本，**并在该需求的 \`notes\` 字段里说明"假设：xxx（具体值），需售前确认是否调整"**。
- 严禁用"需要规范处理"、"应当合理设置"这种把责任推回去的句子来"应付" issue。

### 规则 2：保留原意

改写后的内容必须仍然是原需求要表达的功能，只是更精确、更完整。不要发散到不相关的话题。

### 规则 3：风格一致

用词和原文尽量保持一致，不要从口语突变成学术腔，也不要从需求语切换到产品文档语。

### 规则 4：量纲/术语统一

如果原文存在量纲冲突（如 name 写"人"、description 写"条"），改写时根据 issue 的指引选定一个统一表述，全文一致。

### 规则 5：全局问题（issue.seq=0, type=global）

不直接 mapping 到某条需求。把它们放到 \`global_recommendations\` 数组，每条一句话，描述应该在文档其他地方做的改动。

### 规则 6：仅在确实信息不足时才跳过

如果某条 issue 是 dev_question 且信息确实不足（比如完全没有任何上下文可推断），把它的下标加到 \`skipped_issue_ids\`，**并在 notes 里写出"信息不足无法默认，原因：xxx"**。这是兜底，不是常规选择——绝大多数 dev_question 都能给出一个合理默认值。

---

## 输出格式（必须是合法 JSON，不附加任何文字）：

\`\`\`json
{
  "rewrites": [
    {
      "seq": 1,
      "name": "改写后的标题",
      "description": "改写后的功能描述",
      "reason": "改写后的业务背景",
      "applied_issue_ids": [0, 2, 5],
      "notes": "（可选）假设/补充说明"
    }
  ],
  "global_recommendations": [
    "建议在文档开头补充验收标准章节，包含…"
  ],
  "skipped_issue_ids": []
}
\`\`\`

\`applied_issue_ids\` 中的数字是用户传入的 issues 数组下标（从 0 开始），用于让前端把"哪些 issue 已应用"标记到 UI 上。
`;

export function buildOptimizeUserMessage(
  requirements: Requirement[],
  issues: Issue[]
): string {
  // 只发涉及到的 requirements，节省 token
  const involvedSeqs = new Set(issues.filter((i) => i.seq > 0).map((i) => i.seq));
  const relevantReqs = requirements
    .filter((r) => involvedSeqs.has(r.seq))
    .map((r) => ({
      seq: r.seq,
      name: r.name,
      description: r.description,
      reason: r.reason ?? "",
      platforms: r.platforms,
    }));

  // issues 加上 id（数组下标），方便 AI 输出 applied_issue_ids
  const indexedIssues = issues.map((it, i) => ({ id: i, ...it }));

  return `请根据下列 issues 改写需求。

【涉及的需求列表】
${JSON.stringify(relevantReqs, null, 2)}

【需要应用的 issues】（id 是数组下标，请在 applied_issue_ids 中引用）
${JSON.stringify(indexedIssues, null, 2)}

请按规定的 JSON 格式输出每条需求的改写结果。每条 issue 都必须有归宿：要么进 applied_issue_ids，要么进 skipped_issue_ids，要么是 global 类放进 global_recommendations。`;
}
