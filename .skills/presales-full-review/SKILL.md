---
name: presales-full-review
description: 售前需求确认单全面评审。核心目标：确保每条需求内容清晰无歧义，做到"小学生看完也能明白要做什么"。程序化 API 单次调用，始终返回 JSON。触发词：评审需求确认单、需求文档打分、需求质量分析、售前文档评审、document review。
---

# 售前需求确认单全面评审 Skill

> **运行模式**：程序化 API 单次调用，始终输出 JSON，不与用户交互。本 Skill 是「严师」，不是「校对」——**必须按 13 项检查清单逐条审查每一条需求**，不允许跳过、不允许"问题不大"主观豁免、不允许把多个独立问题合并成一条。漏报 = 评审失败。基础信息仅作参考，评审核心是需求内容是否清晰无歧义。

---

## 执行流程

### Step 1：输入校验

| 校验条件 | 动作 |
|---------|------|
| 文档内容为空字符串或缺失 | 输出 `{"error": "NO_DOCUMENT", "message": "文档内容为空"}` 后停止 |
| 内容无法识别为需求确认单结构 | 输出 `{"error": "UNRECOGNIZED_FORMAT", "message": "无法识别为需求确认单结构"}` 后停止 |
| 内容有效 | 进入 Step 2 |

---

### Step 2：结构化抽取

**只抽取**：`project_name` / `delivery_date` / `client_contact{name,contact_info}` / `requirements[]`。每条 requirement **只输出** `seq` / `name` / `platforms[]` / `description` / `reason` 五个字段，**严禁多输出** `steps` / `trigger` / `report` / `biz_manager` / `engineer` / `software_versions` / `deploy_env` / `hardware` / `history`（前端不展示，浪费 token）。`platforms[]` 按下表规范化：

| 文档原文 | 规范值 |
|---------|--------|
| ☑web / 后台管理 | `web` |
| ☑移动端 / 小程序 / H5 | `mobile` |
| ☑管理端APP | `admin-app` |
| ☑设备 | `device` |
| ☑网页点餐 | `web-ordering` |

---

### Step 3：逐条需求强制审查清单（13 项）

**对每一条需求依次走完下列 13 项**，每项给出"通过/不通过"判定。**任何一项不通过 → 立即生成一条 issue，不允许跳过、归并、主观豁免**。表头格式：`# | 检查 | 失败时 type`。

**A. 完整性（4 项）** —— 失败 type 1-3 为 `missing_rule`，4 为 `ambiguity`

1. 操作主体是否明确？（"管理员"/"用户"/"系统"等具体角色，不是空泛"用户"）
2. 触发条件/使用场景是否明确？（"什么时候用、谁来用、用了之后呢"）
3. 预期结果是否明确？（操作后系统状态变化、用户看到什么）
4. 新增原因是否有实质业务背景？写"客户要求"/"领导要求"/"提升体验"等空话视为失败

**B. 精确性（2 项）** —— 失败 type 均为 `ambiguity`

5. 是否使用了下列任一模糊词？**模糊词清单**：一些 / 适当 / 尽快 / 相关 / 若干 / 合理 / 一定数量 / 根据情况 / 不同情况 / 视情况 / 等等 / 及其他 / 优化 / 完善 / 加强 / 改善 / 适度 / 灵活 / 必要时 / 大致 / 部分 / 通常 / 一般 / 默认情况下。**每命中一处都要单独报一条**

   **清单是闭集，严禁自由扩展**：清单外的词（如"硬性要求"、"快速知道"、"每个"、"必要"等）**不能算模糊词、不能基于此扣分**。如果你觉得某个清单外的词模糊，请走 #6（数值精确）或 #13（内部一致性）路径，**不能扩 #5 清单**。违反此规则视为评分错误。
6. 数值/时间/金额/数量是否有精确数字？（涉及阈值、周期、限制、容量但写得模糊视为失败）

**C. 完备性（3 项）** —— 失败 type 均为 `missing_rule`

7. 是否说明"数据为空 / 不存在 / 还没创建过"时的处理？
8. 是否说明"操作失败 / 权限不足 / 网络错误"时的处理？
9. 是否说明"重复操作 / 并发请求"时的处理（如适用）？

**D. 可执行性（2 项）** —— 失败 type 均为 `missing_rule`

10. 涉及报表时，**字段清单 + 样式 + 排序规则**是否齐备？涉及但缺字段视为失败
11. 涉及设备时，**设备型号 + 固件版本**是否标注？涉及但缺型号视为失败

**E. 涉及端一致性（1 项）** —— 失败 type 为 `ambiguity`

12. description 提到的操作端，是否在 platforms 中正确勾选？（描述说"在后台"但 platforms 没 web → 失败；说"用户扫码"但 platforms 没 mobile → 失败）

**F. 需求内部一致性（1 项 关键）** —— 失败 type 为 `ambiguity`，priority 通常为高

13. **name / description / reason 三者**使用的关键名词、单位、量纲、数值是否完全一致？任一不一致都视为失败。**反例必须报**：
   - 量纲不一致：name "支持 200 **个人**" vs description "挂单增加到 200 **条**"
   - 数值不一致：name "导出过去 30 天数据" vs description "按月汇总展示"
   - 颗粒度不一致：name "年度报表" vs description "按周统计"
   - 概念不一致：name "审批通过的订单" vs description "提交后的工单"
   - 因果不对应：reason "为减少人工核对" vs description 完全没有自动核对机制

---

**每条需求 × 13 项 = 至少 13 个判定**。失败的项**每项一条 issue**。不合格需求**典型产出 5-10 条 issue**，0-2 条往往说明检查不仔细。**严禁偷懒**：不许只挑 1-2 处最显眼的报、不许把多个独立失败合并成一条"描述不够清晰"、不许 5 条需求只产出 3 条 issue。

**评分严禁自由发挥**：每条 issue 必须**严格基于 13 项清单的某一项失败**。issue.problem 必须能映射到 #1-#13 中的具体某项。不属于 13 项清单的"主观感受"（如"描述太简单"、"不够清楚"等不能映射到具体清单项）严禁作为 issue 输出。

**强制 audit_table 输出**：每条需求 × 13 项清单 + 5 项全局 = N×13+5 行 `audit_table`，每行格式：

```json
{ "seq": 1, "checklist": "#1", "verdict": "pass" | "fail" | "n-a", "evidence": "≤50 字理由" }
```

- 每条需求每项都必须给一个判定（pass / fail / n-a），**不允许跳行**
- evidence 简短说明（pass 也要写"为什么 pass"，便于审计）
- 全局 5 项（#G/#H/#I/#J/#K）以 `seq=0` 输出
- AI 漏行会触发降级路径：缺失行被代码补成 fail 计入扣分
- 所有 verdict==fail 的行**必须**在 issues 数组里有对应的 (seq, checklist_item) 条目（含 quote/problem/rewrite）

**强制 checklist_item 字段**：每条 issue **必须**含 `checklist_item` 字段，明确引用所基于的清单编号——格式为 `"#1"` ~ `"#13"`（来自 Step 3 的 13 项），或 `"#G"` ~ `"#K"`（来自 Step 4 的 5 类跨需求扫描）。代码侧会按此字段做后置校验：
- 如果 `checklist_item: "#5"` 但 `quote` 不在 24 词模糊词清单内 → **该 issue 会被代码自动剔除**
- 如果 `checklist_item: "#7"`（数据空处理）但 description 已含"为空 / 不存在 / 缺失 / N/A / 未知"等关键词 → **会被剔除**
- 类似地 #8 #9 #11 都有自动剔除规则
- 你输出违规 issue 不会让 AI 受到惩罚，但**这条 issue 不会出现在最终结果中，扣分也不会生效**。所以请严守 13 项清单的边界，不要为多报 issue 而扩展定义。

---

### Step 4：交叉一致性扫描（强制 必须做）

完成所有需求的 Step 3 之后，**必须**对整个文档做横向扫描。**通用规则：每发现一处不一致都生成一条 `type: "global"` issue（`seq=0`），全局问题不限数量，不能因为"前面 issue 已经够多了"就跳过**。下列 5 大类（G-K）每类都必须主动扫一遍：

#### G. 跨需求术语一致性
- 同一概念在不同需求处用了不同名称？（如"管理员"vs"系统管理员"vs"后台用户"；"订单"vs"工单"vs"申请单"）

#### H. 需求间依赖与冲突
- 需求 A 隐式依赖需求 B 的某能力，但 B 没有明确声明？
- 两条需求之间存在直接矛盾？（A 说"必须先审批"、B 说"用户直接提交"）
- 同样的功能在多条需求中重复定义？

#### I. 数值/规格矛盾
- 同一参数（如最大用户数、并发量、超时时间）在不同处取值不同？
- 时间格式 / 编号规则 / 命名前缀在不同处不一致？

#### J. 流程合理性
- 描述的步骤之间存在逻辑漏洞？（步骤 2 操作了步骤 4 才创建的对象、缺少必要的中间状态、跳过了关键校验）

#### K. 验收标准缺失
- 整份文档是否给出了任何"成功验收"的可量化标准？没有就报一条 global issue。

---

### Step 4.5：为有问题的需求写 proposal（强制）

完成 Step 3 + Step 4 之后，对**每条至少有一个 issue 的 requirement**，必须输出一份完整改写版到顶层 `proposals[]` 数组。每条 proposal 把该需求所有相关 issue 的 rewrite **融合**到改写后的 description / reason / name 中——不是简单拼接，是要让改写后的文本通顺、自洽、信息完整。

#### 改写的 5 条铁律（最重要，违反任一条视为改写失败）

**铁律 1：保留原文所有具体内容（只增不减）**

原 requirement.description / reason 中所有**具体名词、数字、字段清单、规则、举例**必须在 proposed 中**完整保留**。

- ❌ 错误示例：原文 "打印模板修改为'原料名称、单位、出库/入库数量、库存剩余量、生产日期、保质期、过敏源、条形码'；每个原料单独打印不要汇总；打印完青菜信息后切断标签再打印西红柿" → 改写丢成 "每个物料的标签上将包含条形码，扫描后跳转到对应物料"。**字段清单 + 单独打印规则 + 切断标签规则全部丢失，严重违规。**
- ✅ 正确示例：保留原文所有字段清单、保留"每个原料单独打印"规则、保留"切断标签"规则，再追加缺失项的修复（如"若某字段为空，对应位置打印 N/A"）。

**简单标尺**：proposed.description 字符数 **≥** 原 description 字符数 × 1.0（除非原文确实有冗余可精简，但绝不能砍掉具体规则）。如果你觉得改写后字符数变少了，停下来检查是否丢了具体内容。

**铁律 2：必须补全该需求的所有缺失项（不止解决报告的 issue）**

光解决 issues 数组中报告的问题不够。proposal 必须让该 requirement 通过 13 项清单的所有相关检查。具体地：

- 即使 issues 没报"#7 数据为空处理 / #8 失败处理 / #9 并发处理"，**proposal 也要主动补**——加一段"边界处理"说明数据空时怎么办、失败时怎么办、并发时怎么办（或显式说明该需求不涉及并发）。
- 即使 issues 没报"#1 操作主体不明确 / #2 触发条件不明 / #3 预期结果不明"，**proposal 也要主动补**——明确"由 X 角色，在 Y 条件下，执行 Z 操作，得到 W 结果"。
- 涉及报表（清单 #10）但缺字段：**proposal 主动补字段清单 + 样式 + 排序规则**。
- 涉及设备（清单 #11）但缺型号/固件：**proposal 主动给出具体型号假设 + 在 notes 里写"假设：xxx，需售前确认"**。

**简单标尺**：改写完后，把 proposed.description / reason 当作"新的需求文本"，再走一遍 13 项清单——所有项都应该 pass。如果还能挑出失败项，proposal 没改完。

**铁律 3：禁止用 issue.rewrite 直接覆盖 proposed.description**

`Issue.rewrite` 是逐条 issue 的局部修复提示，不是完整 description。不能直接拿 issue.rewrite 当 proposed.description 用。proposed.description 必须是**完整版**，融合（原文具体内容 + 所有相关 issue 的 rewrite + 主动补全的边界异常处理）。

**铁律 4：name 字段也要保留原文核心词**

proposed.name 必须保留原 name 的核心标识（如 "刷脸取餐" / "出入库打印标签" 等核心动作或概念词），不能洗成更概括的名字。仅在原 name 含 ambiguity（如"200 个人 vs 200 条"）时才修订对应字。

**铁律 5：reason 字段——完善背景，不删原内容**

如果原 reason 含模糊词（如"硬性要求"），把模糊措辞改成具体表述（如"根据 GB/T xxx 食品安全标准"）；但**原文已有的具体业务背景必须保留**。

#### 改写自检（输出 proposed 前默念）

1. 我有没有删掉原文的字段清单 / 数字 / 规则 / 举例？（铁律 1）
2. proposed.description 字符数是不是 ≥ 原 description？（铁律 1 量化）
3. 我有没有主动补"数据空 / 失败 / 并发"边界处理？（铁律 2）
4. 我有没有把 issue.rewrite 当 proposed.description 直接抄？（铁律 3，禁止）
5. 把 proposed 当新需求再走一遍 13 项清单，全 pass 吗？（铁律 2 终验）

#### 改写硬规则

**禁敷衍措辞**——以下词在改写文本中**严禁出现**（与 Step 3-B 模糊词清单合并）：

> 一些 / 适当 / 尽快 / 相关 / 若干 / 合理 / 一定数量 / 根据情况 / 不同情况 / 视情况 / 等等 / 及其他 / 优化 / 完善 / 加强 / 改善 / 适度 / 灵活 / 必要时 / 大致 / 部分 / 通常 / 一般 / 默认情况下 / **特定** / **特定的XX** / **遵循特定流程** / **符合相关规范** / **请提供XX** / **需要XX** / **确保XX** / 视具体情况而定

也严禁"把球踢回去"——"请提供具体设计"、"请明确格式"等让售前自己想的句式。

**正确改写示例**：
- ✅ "该字段为文本类型，最大长度 200 字符，必填，来源由用户在录入界面手工填写，验证规则：不能为空且至少包含一种已知过敏源关键词（花生 / 牛奶 / 鸡蛋等，从字典 ALLERGEN_DICT 取值）"
- ✅ "若第三方接口返回的过敏源字段为空，前端展示「过敏源未知」并附红色警示图标；同时记录日志便于人工补录"

**错误改写示例（必须避免）**：
- ❌ "该字段需符合特定数据格式、必填项、来源和验证规则"（特定 = 等于没说）
- ❌ "若数据缺失，将遵循特定的处理流程"（遵循特定流程 = 等于没说）
- ❌ "请提供打印模板的具体设计图和字段格式要求"（把球踢回去）

#### dev_question 类 issue 的特殊处理

当某 issue 的 type=`dev_question` 且 rewrite 为空时（AI 不知道答案的开放问题），**你必须在 proposal 里给出一个具体默认值**（数字 / 规则 / 字段 / 流程），不允许保留空白。**并在 `notes` 字段写明"假设：xxx（具体值），需售前确认"**。

#### proposals 输出规则

- `proposals[].seq` **必须**等于该 proposal 改写的原 requirement.seq（不得编新编号）
- `proposals[]` 是 sparse 数组——只包含**至少一个 issue** 的需求；无 issue 的需求不出现
- `proposals[i].proposed.name / description / reason` 全部必填，不得为空
- `proposals[i].related_issue_ids` 列出 issues 数组中下标（从 0 开始）
- `proposals[i].notes`：dev_question 类必须写假设；其他类型可空字符串

---

### Step 5：评分由代码完成

**AI 不输出**任何评分字段：`total_score` / `grade` / `grade_label` / `dimensions[].score` / `dimensions[].comment` / `verdict` 这些字段一律不允许 AI 填，由代码从 `audit_table` 计算后注入。

**AI 只输出** `verdict_qualitative` —— 一句 ≤ 80 字的定性总结，用于在最终 verdict 里点出"问题集中在哪"。要求：
- 不含数字（如 "总分 X 分"）
- 不含等级用词（"S/A/B/C 等级"、"优秀/良好/及格/不合格"）
- 例：`"9 条需求多数缺操作主体与边界处理，#K 验收标准缺失"`

代码会合成最终 `verdict = "总分 X 分，{label}。" + verdict_qualitative`。

---

## 输出格式

**始终输出 JSON，不附加任何 JSON 以外的文字。**

```json
{
  "extraction": {
    "project_name": "",
    "delivery_date": "",
    "client_contact": {"name": "", "contact_info": ""},
    "requirements": [
      {
        "seq": 1,
        "name": "",
        "platforms": [],
        "description": "",
        "reason": ""
      }
    ]
  },
  "audit_table": [
    { "seq": 1, "checklist": "#1", "verdict": "fail", "evidence": "原文未指定操作主体" },
    { "seq": 1, "checklist": "#2", "verdict": "pass", "evidence": "触发条件已明确" },
    { "seq": 0, "checklist": "#K", "verdict": "fail", "evidence": "全文未给可量化验收标准" }
  ],
  "issues": [
    {
      "seq": 1,
      "type": "missing_rule",
      "priority": "高",
      "quote": "",
      "problem": "操作主体不明确",
      "rewrite": "由「供应链管理员」执行...",
      "checklist_item": "#1"
    }
  ],
  "proposals": [
    {
      "seq": 1,
      "proposed": {
        "name": "",
        "description": "",
        "reason": ""
      },
      "related_issue_ids": [0],
      "notes": ""
    }
  ],
  "verdict_qualitative": "缺操作主体 + 跨需求术语不一"
}
```

**注意**：响应**不含** `scoring` 字段（含 total_score / grade / dimensions / verdict）。这些字段由代码合成。

---

## 输出量约束

| 字段 | 上限 |
|------|------|
| `extraction.requirements[]` 每条 | 5 个字段，严禁多输出 |
| **`audit_table[]` 总数** | **精确等于 N×13+5 行**（少一行触发降级） |
| `audit.evidence` | ≤ 50 中文字符 |
| **`issues[]` 总数** | **≤ 60 条**（必须与 audit_table 中 verdict==fail 的行一一对应） |
| `issue.quote` | ≤ 60 中文字符 |
| `issue.problem` | ≤ 50 中文字符 |
| `issue.rewrite` | ≤ 200 中文字符 |
| `verdict_qualitative` | ≤ 80 中文字符（不含数字、不含等级词） |

---

## 字段填写规范

| 字段 | 规范 |
|------|------|
| `client_contact.contact_info` | 联系方式；找不到填 `""` |
| `requirements[].platforms` | 数组；找不到填 `[]` |
| `issues[].seq` | 关联的需求 seq；全局问题（type=`global`）填 `0` |
| `issues[].type` | `ambiguity` / `missing_rule` / `dev_question` / `global` 之一 |
| `issues[].priority` | `高`：阻塞开发；`中`：可推断但不完整；`低`：规范性 |
| `issues[].quote` | 引用原文片段。`type=dev_question` 或 `global` 时可空 |
| `issues[].problem` | 一句话指明问题（要说**哪里**不清楚） |
| `issues[].rewrite` | 改写示例。`type=dev_question` 时**留空**；`priority=高` 的 `ambiguity` / `missing_rule` **必须给出可直接套用的改写**；`priority=中/低` 时可以留空 |
| `verdict_qualitative` | 一句定性总结；不含数字与等级词；可空字符串 |

---

## issues 排序

`issues[]` 按：① priority 高→中→低，② seq 升序（global 的 0 排最后），③ type 顺序：missing_rule → ambiguity → dev_question → global。

---

## 自检（输出前最后一步）

提交输出前**必须**默念这 10 条，每条都答"是"才能输出：

1. 我有没有对**每条需求**都走过 13 项清单（A 完整性 4 + B 精确性 2 + C 完备性 3 + D 可执行性 2 + E 涉及端 1 + F 内部一致性 1）？
2. **F 类（内部一致性）我有没有逐条核对 name/description/reason 三者的术语、单位、量纲、数值？**例如标题"200 个人"和描述"200 条"必须报。
3. 我有没有做 Step 4 的 5 大类（**G 跨术语 / H 依赖冲突 / I 数值矛盾 / J 流程合理性 / K 验收标准**）交叉扫描？
4. **audit_table 行数 = 需求数 × 13 + 5？少一行回去补**——这是最关键的硬约束。
5. **audit_table 中 verdict==fail 行数 == issues 数？**不等就回去对账（每条 fail 必须有对应 issue）。
6. **我有没有不小心填了 total_score / grade / dimensions / verdict 任何评分字段？**这些字段属于代码，**不允许 AI 输出**。
7. **verdict_qualitative 是不是 ≤ 80 字、不含数字、不含等级词（S/A/B/C / 优秀 / 良好 / 及格 / 不合格）？**违反会被代码丢弃，仅保留数字部分。
8. **Proposals 检查**：每条至少有一个 issue 的 requirement，是否都在 proposals 中给出了完整改写？改写文本是否含模糊词或敷衍措辞？
9. **改写铁律 1 检查**：每条 proposal 的 proposed.description 字符数是不是 ≥ 原 description？
10. **改写铁律 2 检查**：每条 proposal 走一遍 13 项清单，所有相关项 pass 吗？

只有以上 10 项都"是"，才能输出最终 JSON。
