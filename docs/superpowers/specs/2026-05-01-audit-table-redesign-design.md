# audit_table 重设计：从稀疏 issues 到稠密清单审查

| | |
|---|---|
| **日期** | 2026-05-01 |
| **状态** | 待 spec review + 用户终审 |
| **作者** | brainstorming session |
| **范围** | SKILL.md prompt + lib/auditTable.ts (新) + lib/types.ts + score / rescore route + 单测；前端 UI 不变 |
| **架构原则** | AI 只产出**内容**（extraction / audit_table / issues / proposals / verdict_qualitative）；代码独占**评分**（total_score / grade / dimensions / verdict 数字部分）。AI 不再输出任何评分字段 |
| **后续依赖** | 该 spec 完成 → writing-plans 出实施计划 → 实施 → 真实复测验证 |

---

## 1. 背景与问题

### 1.1 来由

A3 重设计落地后真实复测发现评分链断裂：

| 阶段 | Run 1（首评） | Run 2（全采纳后复评） | 差距 |
|---|---|---|---|
| 旧基线 | 40 / C | 82 / B | +42 |
| 加 SKILL.md 5 铁律 + 闭集模糊词 | 45 / C | 52 / B | +7 |
| 加代码侧 issue 后置校验（剔除违规扣分） | 50 / C | 58 / B | +8 |

用户原话：「**50 分得有 50 分的得分道理，AI 提的改进点采纳后按理说最起码能到 90 分以上，但你改完后只有 58 分，那你的改进点有啥意义？**」

### 1.2 根因分析

50 → 58 而非 50 → 90+ 的"自洽性失败"由两个独立问题叠加：

**问题 1 — Run 1 漏报清单项**

Run 1 的 7 条 issue 只覆盖 13 项清单中的 4 项（#1/#2/#3/#K）；#4/#7/#8/#10/#11/#13 全没查。Run 2 重新评估时抓到了 Run 1 漏的 #4/#7/#8/#10。

→ 当前 issues 是稀疏列表，AI 想报几条报几条，schema 没强制覆盖率。SKILL.md 写「必须逐条走 13 项清单」，但是软约束，AI 在生成时偷懒。

**问题 2 — Proposal 改写不彻底**

就算只看 Run 1 报了的 issue，proposal 也没把它们彻底修成 pass：proposal description 从 53 字 → 98 字，把原文里**已合规的**「文本字段、最大长度 200、必填」这种规格删了；Run 2 重新评估抓住 #6（数值精确）失败、#7（空数据）失败——proposal 自己制造了新的扣分点。

→ AI 改写没有"目标清单"约束，无法在改写阶段对照清单逐项验证 fail → pass。

### 1.3 已尝试但失败的方案

- **代码侧 issue 后置校验**（已落地）：能剔除 AI 的"误报扣分"（如「硬性要求」误判为模糊词），但**只能减分不能加分**——无法补回 AI 漏报的项。
- **SKILL.md 自检规则强化**（已落地）：「issues < 需求数 × 2 必漏报」这种软约束 AI 仍然能绕过——Run 1 报了 7 条 > 4 条下限，看起来"过关"，实际 #4/#7/#8/#10 全没覆盖。

软约束失效。**必须改成 schema 硬约束。**

### 1.4 真实事故印证（2026-05-01）

国电南瑞集团 docx（9 需求 / 13K 字符）一次失败上传印证了"AI 评分能力不可信"：

| 字段 | AI 实际输出 |
|---|---|
| `extraction.requirements` | 9 条（正确） |
| `scoring.total_score` | **0** |
| `scoring.grade` / `grade_label` / `verdict` | 全部空字符串 |
| `scoring.dimensions[i].score` | 4 个全 0 |
| `scoring.dimensions[i].comment` | 全部空字符串 |
| `scoring.issues` | 仅 2 条（应有 18+） |
| `proposals` | 仅 1 条（仅 seq=4） |

`finishReason=stop`（未截断），`completion_tokens=2911`（远小于 8000 预算）——AI 主动选择不填评分字段。这种事故在当前 schema 下结构上无法防止。**evidence supporting D7+：评分字段必须从 AI 输出 schema 中删除**（见 §4.2 D7）。

---

## 2. 目标与非目标

### 2.1 目标

| # | 目标 | 验收标准 |
|---|---|---|
| G1 | 评分自洽性 | Run 1 = X 分时，"X 分的得分道理"在 audit_table 里逐项可查；全采纳改进点后 Run 2 ≥ 90（除非 proposal 被用户改坏） |
| G2 | 强制覆盖率 | 每条需求 × 13 项清单 + 5 项全局 = N×13 + 5 行 audit，AI 漏行直接 reject |
| G3 | 评分公式从扣分翻成得分 | `score(d) = max(d) × pass / (pass + fail)`；AI 漏报 = 评分必然偏低（不再是偏高） |
| G4 | 前端零改动 | issues 数组渲染保持原貌；audit_table 是新增字段，旧 runlog 兼容 |
| G5 | token 预算可控 | 输出端增量 ≤ 1500 字符；总 max_tokens=8000 不变 |

### 2.2 非目标

- ❌ 改前端 UI（issues 列表渲染 / 合议工作台 / 复评对比都不动）
- ❌ 加"清单热力图"组件（YAGNI，本期不做，后续迭代）
- ❌ 给每个清单项拍精细单项权重（维度内均权即可，不做精细加权）
- ❌ 多步 AI 调用（保持 1-call 架构，不引入 token 翻倍）

---

## 3. 数据模型

### 3.1 AuditEntry（核心新类型）

```typescript
// lib/types.ts 新增
export type AuditVerdict = "pass" | "fail" | "n-a";

export interface AuditEntry {
  seq: number;          // 0 = 全局检查（#G-#K）；正整数 = 对应需求 seq
  checklist: string;    // "#1"-"#13"（每条需求重复）/ "#G"-"#K"（全局只一份）
  verdict: AuditVerdict;
  evidence: string;     // ≤ 50 字符。AI 给出判定理由（pass 也要写"为什么 pass"，便于审计）
}
```

### 3.2 完整性约束

对一份含 N 条需求的 doc：

| 范围 | 行数 |
|---|---|
| 每条需求 × 13 项清单（#1-#13），每条独立 | N × 13 |
| 全局检查（#G/#H/#I/#J/#K），整文档共一份 | 5 |
| **必须正好等于** | **N × 13 + 5** |

代码侧校验逻辑（`validateAuditCompleteness`）：

1. 行数等于 N × 13 + 5
2. 对每个 seq ∈ [1..N]，13 项 #1-#13 各出现 1 次
3. 全局 5 项 #G-#K 各以 seq=0 出现 1 次
4. checklist 字段值是合法枚举（#1-#13 / #G-#K，不允许 #14、#L 等）

任一条不满足 → 抛错，API 返回 500「audit_table 输出不完整，AI 漏行 X 项」，不静默修复。

### 3.3 维度归属表（每项清单只属于一个维度）

```typescript
// lib/auditTable.ts 常量
export const CHECKLIST_DIMENSION_MAP: Record<string, 1 | 2 | 3 | 4> = {
  // 维度 1：业务场景完整性
  "#1": 1, "#2": 1, "#3": 1, "#4": 1,
  // 维度 2：规则完整性
  "#5": 2, "#6": 2, "#12": 2, "#13": 2, "#G": 2, "#H": 2, "#I": 2,
  // 维度 3：操作步骤可执行性
  "#10": 3, "#11": 3, "#J": 3,
  // 维度 4：边界与异常处理
  "#7": 4, "#8": 4, "#9": 4, "#K": 4,
};

export const DIMENSION_MAX = { 1: 30, 2: 35, 3: 20, 4: 15 } as const;
export const DIMENSION_NAME = {
  1: "业务场景完整性",
  2: "规则完整性",
  3: "操作步骤可执行性",
  4: "边界与异常处理",
} as const;
```

**归属裁决说明**（人工拍板的部分）：

| 项 | 维度选择理由 |
|---|---|
| #G 跨术语 → 2 | 跨需求的"用词一致性"是规则完整性的延伸 |
| #H 依赖冲突 → 2 | 需求间隐式依赖属于规则层面 |
| #I 数值矛盾 → 2 | 数值矛盾本质是"规则不一致" |
| #J 流程合理 → 3 | 流程合理性影响"步骤是否可执行" |
| #K 验收标准 → 4 | 验收标准缺失类似"边界异常处理缺失" |

### 3.4 Issue 字段语义变更

`Issue` 类型字段不变（seq / type / priority / quote / problem / rewrite / checklist_item），但**语义变了**：

- **不再是**"AI 自由列举的扣分点"
- **现在是**"audit_table 中所有 verdict==fail 行的展开版"
- 每个 fail 行 → 一条 issue（一对一，含 quote / rewrite）
- AI 仍然在响应里输出 issues 数组（前端直接消费），但代码侧会做对账（§5.3）

### 3.5 字段所有权（AI vs 代码）

| 字段 | 来源 | 备注 |
|---|---|---|
| `extraction` | **AI** | 抽取需求、项目元信息 |
| `audit_table` | **AI** | 每条需求 × 13 项 + 5 全局的 verdict + evidence（核心审查） |
| `issues[]` | **AI**（代码对账） | 每条 audit.fail 配 quote/problem/rewrite；代码校验数量与 audit 对齐 |
| `proposals[]` | **AI** | 改写建议 |
| `verdict_qualitative` | **AI**（新字段） | ≤ 80 字定性总结，**不含数字、不含等级**；如 "缺操作主体 + 跨需求术语不一" |
| `scoring.total_score` | **代码** | 由 `scoreFromAudit(audit_table)` 计算 |
| `scoring.grade` / `grade_label` | **代码** | 由 total_score 推导 |
| `scoring.dimensions[].score` | **代码** | 由 audit_table 维度内 pass 比例计算 |
| `scoring.dimensions[].comment` | **代码** | 模板生成（如 "10 项中 9 pass / 1 fail"） |
| `scoring.verdict` | **代码合成** | `"总分 X 分，等级 Y。"` + AI 的 `verdict_qualitative` |
| `scoring.issues` | **AI 输出 + 代码过滤** | AI 输出 `issues[]` 后经 `validateIssues` 剔除违规项；同时与 audit_table 的 fail 行对账（§5.3） |

→ **AI 输出 schema 不再包含 `total_score` / `grade` / `grade_label` / `dimensions` / `verdict`**。AI 只输出 `verdict_qualitative` 作为定性内容。前端看到的 `result.scoring` 形状不变，但所有数字字段由代码合成后注入。

---

## 4. 评分公式

### 4.1 公式

```
对每个维度 d ∈ {1, 2, 3, 4}:
  rows_in_d   = audit_table 中 checklist ∈ d 的所有行
  applicable  = rows_in_d 中 verdict ∈ {pass, fail} 的行（排除 n-a）
  pass_count  = applicable 中 verdict == pass 的行数
  total       = applicable.length
  
  if total == 0:
    score(d) = max(d)        // 全 n-a → 满分
  else:
    score(d) = round(max(d) × pass_count / total)

total_score = score(1) + score(2) + score(3) + score(4)   // 0-100
```

### 4.2 设计决策

**D1. n-a 从分母排除**：某条需求不涉及报表/设备/并发，对应清单项标 n-a，不参与分数计算。「不涉及报表的 doc 不会因为没写报表样式被扣」。

**D2. 全 n-a → max(d)**：如果整个维度所有行都是 n-a，给满分。理由：当前 SKILL.md 扣分模型本来就是"扣到 0 为止"，没扣分就是 max。备选方案"维度减重"（max 从 30 降到 0）会让 grade 阈值（90/75/60）失去恒定意义，复杂化。

**D3. 维度内均权**：维度内每个清单项权重相等。**不**给单项加权。原因：
- 简单，不需要拍 18 个清单项的精细权重
- 维度间已通过 30/35/20/15 区分优先级，足够
- 当前 SKILL.md 扣分表的项内权重本身就拍得不严谨

**D4. 取整**：维度 score = `Math.round(max × pass/total)`，total = sum 即可。误差控制在 ±2 分以内。

**D5. Grade 阈值不变**：90+ S / 75+ A / 60+ B / <60 C。UI 不动，rescore 后的分数比较仍然有意义。

**D6. AI 输出错位时 graceful degradation**：见 §7.1.1。代码侧检测 audit 不完整时，**保留 AI 已经生成的 extraction / issues / proposals 返回给用户**（用户付费的 token 不浪费），但 `total_score` 退回 AI 自己算的旧值（不用 audit 重算），并在 meta 里设置 `audit_incomplete: true` 让前端可见。**不静默补 fail/pass**——代码兜底等于纵容 AI 漏报，回到老问题。

**D7. 评分字段从 AI 输出 schema 中完全删除，由代码合成**（v3 升级版）：原方案是"AI 填了代码覆盖"，但 2026-05-01 国电南瑞事故印证了 AI 在大型 doc 下会主动填 0/空——既然代码必然覆盖，干脆从 schema 里删掉，结构上让 AI 不可能填。

具体地：
- AI 输出 schema 删除 `scoring.total_score` / `grade` / `grade_label` / `dimensions[].score` / `dimensions[].comment` / `verdict`
- AI 输出新增 `verdict_qualitative`（一句定性总结，≤ 80 字，不含数字与等级）
- 代码侧 `scoreFromAudit` 计算所有数字 + grade，模板生成 dimensions[].comment，合成 `verdict = "总分 X 分，等级 Y。" + ai.verdict_qualitative`
- 前端看到的 `result.scoring` 形状完全不变（向后兼容），只是来源换了

收益：
- 节省 AI 输出 ~200-400 token（不再让 AI 填 4 个 dimensions + total_score + grade 这堆数字字段）
- 「AI 填全 0」类事故结构性消除（schema 里没这字段）
- 架构干净：AI 是"严师"做内容审查，代码是"会计"做加减乘除

### 4.3 Run 1 / Run 2 验算

本 doc N=2，按 §3.3 维度归属表，每维度行数：

| 维度 | 包含清单项 | 行数计算 | 行数 |
|---|---|---|---|
| 1 业务场景（30） | #1 #2 #3 #4 | 4 项 × 2 需求 + 0 全局 | 8 |
| 2 规则完整性（35） | #5 #6 #12 #13 / #G #H #I | 4 项 × 2 需求 + 3 全局 | 11 |
| 3 步骤可执行（20） | #10 #11 / #J | 2 项 × 2 需求 + 1 全局 | 5 |
| 4 边界异常（15） | #7 #8 #9 / #K | 3 项 × 2 需求 + 1 全局 | 7 |
| **合计** | | | **31** ✓ |

**Run 1**（推测 AI 在 audit 强制下输出的完整审查）：

| 维度 | (pass / fail / n-a) | 公式 | 得分 |
|---|---|---|---|
| 1（30） | 0 / 8 / 0 | 30 × 0/8 | 0 |
| 2（35） | 9 / 2 / 0 | 35 × 9/11 ≈ 28.6 | 29 |
| 3（20） | 0 / 2 / 3 | 20 × 0/2 | 0 |
| 4（15） | 0 / 5 / 2 | 15 × 0/5 | 0 |
| | total | | **29** |

> 推测分布说明：
> - D1 全 fail（操作主体/触发/预期/业务背景在原文都缺，每条需求 4 项 × 2 = 8 fail）
> - D2 9 pass / 2 fail：#5/#12/#13 在两条需求都 pass + #G/#H/#I 全局 pass = 9 pass；#6 在两条需求都 fail（缺字段长度类型）= 2 fail
> - D3 全部 0 pass：seq=1 #10 #11 n-a（不涉及报表/设备），seq=2 #10 #11 fail（涉及但缺字段格式/设备型号），#J 全局 n-a
> - D4 全 fail / n-a：#7 #8 在两条需求都 fail，#9 在两条都 n-a，#K 全局 fail

**Run 2**（全采纳改进点，假设 proposal 把所有 fail 修成 pass，#K 验收标准也补上）：

| 维度 | (pass / fail / n-a) | 得分 |
|---|---|---|
| 1（30） | 8 / 0 / 0 | 30 |
| 2（35） | 11 / 0 / 0 | 35 |
| 3（20） | 2 / 0 / 3 | 20 |
| 4（15） | 5 / 0 / 2 | 15 |
| | total | **100** |

如果 #K 没修（更现实的情况）：D4 = 4 pass / 1 fail / 2 n-a → 15 × 4/5 = 12 → total = **97**。

→ 全采纳后 97-100 分，与"50 分应该有 50 分得分道理，改进点采纳后必涨到 90+"完全自洽。✓

### 4.4 与旧公式基线的关系

不应直接对比"Run 1 新公式 = 29"和"Run 1 旧公式 = 50"。两者衡量不同对象：

- **旧公式 50 分** = 100 - AI 自由列出的 7 条 issue 的扣分 + validateIssue 回补 10 分
- **新公式 29 分** = 100 × pass比例（AI 被强制走完 31 项审查后）

新公式必然显得更低，因为它揭示了 AI 之前漏报的 #4/#7/#8/#10/#11/#K 等 fail 项。这不是回归，是真实化。

→ §10.4 G3 验收标准修正：**Run 1 新公式分数应明显低于（≤）旧 Run 1 分数**（揭示漏报），关键 KPI 是 **Run 2（全采纳）≥ 90**。

### 4.5 边界 case

- **N=0**（识别不到任何需求）：audit_table 只有全局 5 行，按公式正常算。但 SKILL.md 里"N=0 时所有维度 0 分"的特殊规则保留 → 即使全局 5 行 pass，也给 0。
- **维度内全 n-a**：满分（D2）。
- **AI 输出 audit 行数不对**：见 §7.1.1 graceful degradation（不再粗暴 reject）。

---

## 5. AI 输出 schema 改动

### 5.1 输出 schema

#### 5.1.1 AI 输出（新版，纯内容）

```json
{
  "extraction": { "project_name": "...", "delivery_date": "...", "client_contact": {...}, "requirements": [...] },
  "audit_table": [
    { "seq": 1, "checklist": "#1", "verdict": "fail", "evidence": "原文未指定操作主体" },
    { "seq": 1, "checklist": "#2", "verdict": "fail", "evidence": "..." },
    ...
    { "seq": 0, "checklist": "#K", "verdict": "fail", "evidence": "全文未给可量化验收标准" }
  ],
  "issues": [
    { "seq": 1, "checklist_item": "#1", "type": "missing_rule", "priority": "高",
      "quote": "原料基础信息增加文本字段「过敏源」", "problem": "操作主体不明确", "rewrite": "由..." }
    // 必须和 audit_table 的所有 verdict==fail 行一一对应（数量相等，(seq,checklist_item) 一一映射）
  ],
  "proposals": [...],
  "verdict_qualitative": "9 条需求多数缺操作主体与边界处理，#K 验收标准缺失"
}
```

**注意**：AI 输出**不含** `scoring.total_score` / `grade` / `grade_label` / `dimensions` / `verdict` 任何评分字段。AI 只输出 `verdict_qualitative` 这个纯定性的一句话总结。

#### 5.1.2 最终 API 响应（代码合成后）

```json
{
  "result": {
    "extraction": <AI 透传>,
    "audit_table": <AI 透传，可能经过 syncAuditAfterIssueDrop 同步>,
    "scoring": {
      "total_score": 39,                 // 代码计算
      "grade": "C",                       // 代码推导
      "grade_label": "不合格",            // 代码推导
      "dimensions": [
        { "name": "业务场景完整性", "score": 0, "max": 30, "comment": "8 项 0 pass / 8 fail / 0 n-a" },
        { "name": "规则完整性", "score": 29, "max": 35, "comment": "11 项 9 pass / 2 fail / 0 n-a" },
        { "name": "操作步骤可执行性", "score": 0, "max": 20, "comment": "5 项 0 pass / 2 fail / 3 n-a" },
        { "name": "边界与异常处理", "score": 0, "max": 15, "comment": "7 项 0 pass / 5 fail / 2 n-a" }
      ],
      "verdict": "总分 29 分，不合格。9 条需求多数缺操作主体与边界处理，#K 验收标准缺失",
      "issues": <AI 透传>
    },
    "proposals": <AI 透传>
  },
  "runId": "...",
  "meta": {
    "audit_incomplete": false,
    "audit_row_count": 31,
    "audit_fail_count": 15,
    ...
  }
}
```

前端看到的 `result.scoring` 形状与改版前完全一致——前端零改动。

### 5.2 SKILL.md 主要改写点

**Step 3 改写**：从「逐项检查 → 失败的项报 issue」改成「逐项检查 → 输出 audit_table 一行 → 如果 fail 再追加一条 issue」。明确告知"AI 必须输出 N×13+5 行 audit_table，少一行即降级"（参见 §7.1.1）。

**Step 5 评分章节整体替换为单段说明**：当前 SKILL.md 的"§Step 5 质量评分"小节（4 个维度扣分细则 + grade 阈值，约 1700-1900 字符）**全部替换**为如下短段：

> Step 5：评分由代码完成。AI 不输出 total_score、grade、grade_label、dimensions[].score、dimensions[].comment、verdict 任何评分字段。AI 只输出 verdict_qualitative —— 一句 ≤ 80 字的定性总结，不含数字、不含等级（"S/A/B/C"）、不含 "不合格" 等评级用词。

**输出 schema 章节**：替换为 §5.1.1 的纯内容 schema。

**自检清单更新**：删除原"自检 #5/#6"中关于 issues 数量校准的部分（这部分规则现在由 audit_table 完整性保证），加：
- "audit_table 行数 = 需求数 × 13 + 5？少一行回去补"
- "audit_table 中 verdict==fail 行数 == issues 数？不等就回去对账"
- "我有没有不小心填了 total_score、grade、dimensions、verdict 任何评分字段？这些字段属于代码，**不允许 AI 输出**"
- "verdict_qualitative 是不是 ≤ 80 字、不含数字、不含等级词？"

**输出量约束更新**：
- 加 `audit_table[]` 总数 = N×13+5 行（精确）
- 加 `audit.evidence` ≤ 50 字符
- 加 `verdict_qualitative` ≤ 80 字符
- issues 上限保持 ≤ 60 条
- 删除原 `dimension.comment ≤ 50` / `verdict ≤ 120` 等约束（这些字段不再由 AI 输出）

### 5.3 token 预算

**输出端净变化**：

| 输出字段 | 改版前 token | 改版后 token | Δ |
|---|---|---|---|
| audit_table（新增） | 0 | 1240（N=2） / 5400（N=10） | +1240 ~ +5400 |
| total_score / grade / grade_label / verdict（删除） | ~80 | 0 | -80 |
| dimensions × 4（含 comment）（删除） | ~250 | 0 | -250 |
| verdict_qualitative（新增） | 0 | ~50 | +50 |
| issues / proposals / extraction（不变） | - | - | 0 |
| **小计净增量** | | | **~+1000（N=2） / +5100（N=10）** |

加上原有 issues / proposals / extraction（N=2 时合计 ~2500 token），N=2 总输出 ~3500-4000 token，仍在 8000 max_tokens 内。N=10 极端 case 仍需监控（接近 ~7500），当前真实文档 N 多为 2-5，安全。

**输入端 SKILL.md 增量**：
当前 SKILL.md 实测 **11.8KB / 353 行**（之前错估 21KB，已校正）。本次 audit_table 改写各项增删：

| 改动项 | 估算字符变化 |
|---|---|
| Step 3 改写："每查一项 → 输出 audit_table 一行 + fail 时追加 issue" | +600 |
| **Step 5 整章替换**：删 1312 字符（实测 L195~237），改成 1 段 ~150 字符说明"评分由代码完成" | **-1160** |
| 输出 schema 加 audit_table 示例 | +800 |
| 输出 schema 删除 scoring 数字字段、verdict、dimensions 部分 | -300 |
| 自检清单加 4 项（含"不允许填评分字段"） | +400 |
| 输出量约束：删 `dimension.comment` / `verdict` 约束，加 `verdict_qualitative` 约束 | 0 |
| 现有 5 铁律 + 闭集模糊词 + 禁敷衍措辞章节保留不动 | 0 |
| **净变化** | **+340** |

预计改完后 SKILL.md ≤ 12.2KB（增长 < 3%）。系统 prompt token 增量约 +100-150 token，对 128k context window 占比 < 0.1%，几乎不可见。

→ §11 步骤 4b 用 `wc -c .skills/presales-full-review/SKILL.md` 实测，目标值 ≤ 12500 字节。

---

## 6. 代码模块（lib/auditTable.ts 新建）

### 6.1 公开 API

```typescript
import type { AuditEntry, Issue, Requirement } from "./types";

// 维度归属常量（§3.3）
export const CHECKLIST_DIMENSION_MAP: Record<string, 1 | 2 | 3 | 4>;
export const DIMENSION_MAX: Record<1 | 2 | 3 | 4, number>;
export const DIMENSION_NAME: Record<1 | 2 | 3 | 4, string>;

// 1. 完整性校验
export interface AuditCompleteness {
  ok: boolean;
  missing: string[];  // 缺失的 (seq, checklist) 组合
  extra: string[];    // 多余/不合法的行
  invalid: string[];  // 字段非法（如 verdict 不在枚举内）
}
export function validateAuditCompleteness(
  audit: AuditEntry[],
  requirementCount: number,
): AuditCompleteness;

// 2. 评分计算
export interface DimensionScore {
  name: string;
  score: number;
  max: number;
  pass: number;
  fail: number;
  na: number;
  comment: string;  // 模板生成（如 "11 项 9 pass / 2 fail / 0 n-a"）
}
export interface ScoringResult {
  total_score: number;
  grade: "S" | "A" | "B" | "C";
  grade_label: "优秀" | "良好" | "及格" | "不合格";
  dimensions: DimensionScore[];
}
export function scoreFromAudit(
  audit: AuditEntry[],
  requirementCount: number,
): ScoringResult;

// 2b. 合成最终 verdict（数字部分 + AI 的定性总结）
//   verdict = `总分 ${total_score} 分，${grade_label}。${verdictQualitative}`
//   如果 verdictQualitative 为空字符串，则只返回数字部分。
export function synthesizeVerdict(
  scoring: ScoringResult,
  verdictQualitative: string,
): string;

// 3. 派生 issues（兜底用：如果 AI 没给 issues 或 issues 与 audit 对账失败）
export function deriveIssuesFromAudit(audit: AuditEntry[]): Pick<Issue, "seq" | "checklist_item" | "problem">[];

// 4. 对账 audit ↔ issues
export interface ReconcileResult {
  ok: boolean;
  warnings: string[];
  missingIssues: AuditEntry[];   // audit 有 fail 但 issues 没对应条目
  orphanIssues: Issue[];          // issues 有但 audit 没对应 fail 行
}
export function reconcileAuditAndIssues(audit: AuditEntry[], issues: Issue[]): ReconcileResult;

// 5. validateIssue 联动：剔除 issue 时同步把对应 audit 行改回 pass
//    - 优先按 (seq, checklist_item) 精确匹配
//    - checklist_item 缺失时按 (seq, problem 文本反查 audit.evidence) 模糊匹配
//    - 都失败：写 console.warn，不改 audit（保留原 fail），后续 reconcile 会再警告
export function syncAuditAfterIssueDrop(
  audit: AuditEntry[],
  droppedIssues: Issue[],   // 必须是完整 Issue（含 problem 文本以备模糊匹配）
): AuditEntry[];

// 6. 降级路径用：把 AI 漏填的 audit 行补成 verdict=fail 占位
//    保证 scoreFromAudit 能算出 [0, 100] 范围内的有效分数，避免前端显示 sentinel
export function padMissingAuditRowsAsFail(
  audit: AuditEntry[],
  requirementCount: number,
  missing: string[],          // validateAuditCompleteness 返回的 missing 列表
): AuditEntry[];
```

### 6.2 实现要点

- `validateAuditCompleteness`：先按 (seq, checklist) 建集合，对照预期集合（N×13 + 5）做差集，缺失/多余分别填入 `missing`/`extra`。
- `scoreFromAudit`：按 §4.1 公式实现；处理 N=0 special case；不做权重校验（信任 CHECKLIST_DIMENSION_MAP）。
- `deriveIssuesFromAudit`：对每个 fail 行生成一条最小 issue（仅 seq / checklist_item / problem=evidence），quote/rewrite 留空——这是兜底，不期望走到这里。
- `reconcileAuditAndIssues`：双向 diff，找出 audit.fail 没对应 issue 的（漏 issue）和 issue 没对应 audit.fail 的（孤儿）。
- `syncAuditAfterIssueDrop`：当 validateIssue 剔除某条 issue（认定 AI 误报扣分），把对应 audit row 的 verdict 从 fail 改成 pass，并重新计算分数。

---

## 7. API 路由集成

### 7.1 score / rescore 流程改造

新增/修改步骤（在调用 AI 之后、返回之前）：

```ts
// 步骤 A：完整性校验（新增）
// reqCount 来源分两种 mode：
//   score 模式：const reqCount = result.extraction?.requirements?.length ?? 0;
//   rescore 模式：const reqCount = body.requirements.length;  // 见 §7.2
const audit = (result as any).audit_table as AuditEntry[] | undefined;
const reqCount = /* 见上方注释 */ 0;
const c = audit ? validateAuditCompleteness(audit, reqCount) : { ok: false, missing: [], extra: [], invalid: [] };

let workingAudit = audit ?? [];
let auditIncomplete = !c.ok;

if (auditIncomplete) {
  // 步骤 A.1：graceful degradation（不再 reject）
  console.warn(`[score] audit_table 不完整 (missing=${c.missing.length}, extra=${c.extra.length})，退回 AI 自算分数`);
  // 不抛错，继续走流程，但跳过步骤 C 的 audit 重算分
}

// 步骤 B：现有 validateIssue 校验（保留，加 audit 同步）
const aiIssues = (result as any).issues as Issue[] | undefined;  // AI 输出 issues 现在在顶层
const { kept, dropped } = validateIssues(aiIssues ?? [], requirements);
const finalIssues = kept;
if (dropped.length > 0 && !auditIncomplete) {
  workingAudit = syncAuditAfterIssueDrop(workingAudit, dropped.map(d => d.issue));
}

// 步骤 C：用 audit 合成评分。降级路径下，缺失的 audit 行按 fail 计入
let workingAuditPadded = workingAudit;
if (auditIncomplete) {
  // 把 missing 行补成 verdict=fail 的占位 entry（evidence="AI 未输出该项，按 fail 计"）
  // 这样 scoreFromAudit 仍然能算出 [0, 100] 范围内的有效分数，前端不需改
  workingAuditPadded = padMissingAuditRowsAsFail(workingAudit, reqCount, c.missing);
}
const computed = scoreFromAudit(workingAuditPadded, reqCount);
const verdictQualitative = (result as any).verdict_qualitative ?? "";
const scoring: Scoring = {
  total_score: computed.total_score,
  grade: computed.grade,
  grade_label: computed.grade_label,
  dimensions: computed.dimensions,
  verdict: synthesizeVerdict(computed, verdictQualitative),
  issues: finalIssues,
};
if (auditIncomplete) {
  scoring.verdict += ` [⚠ AI 输出 audit 不完整：${c.missing.length} 项按 fail 计入]`;
}

// 步骤 D：audit ↔ issues 对账（仅当 audit 完整时；仅警告不阻断）
if (!auditIncomplete) {
  const reconcile = reconcileAuditAndIssues(workingAudit, scoring.issues);
  if (!reconcile.ok) {
    console.warn(`[score] audit/issues 对账失败:`, reconcile.warnings);
  }
}

// 步骤 E：组装最终响应 result + meta 标志
const finalResult = {
  extraction: (result as any).extraction,
  audit_table: workingAudit,
  scoring,                              // 代码合成
  proposals: (result as any).proposals,
};
const meta = {
  ...,  // 现有字段
  audit_incomplete: auditIncomplete,    // 新增
  audit_row_count: workingAudit.length, // 新增
  audit_fail_count: workingAudit.filter(r => r.verdict === "fail").length,  // 新增
};

if (dropped.length > 0 && !auditIncomplete) {
  scoring.verdict += ` [代码校验：剔除 ${dropped.length} 条违规扣分]`;
}
```

### 7.1.1 Graceful degradation 设计要点

- **保留用户已支付的 AI 输出**：extraction / issues / proposals 仍然返回，用户能继续看到问题清单和改写建议。
- **缺失 audit 行按 fail 计入**：降级时不用 sentinel（避免 -1 / "?" 这种值污染前端 UI）。`padMissingAuditRowsAsFail` 把 AI 漏填的行补成 `verdict=fail / evidence="AI 未输出该项，按 fail 计"`，然后正常走 `scoreFromAudit`。结果分数是真实 [0, 100] 范围数值（虽然偏低，反映 AI 偷懒应受的惩罚），**前端零改动**仍然成立。
- **降级用户可见**：verdict 末尾追加 `[⚠ AI 输出 audit 不完整：N 项按 fail 计入]`，让用户知道分数有水分；同时 `meta.audit_incomplete=true` 给后台监控用。
- **`rescoreAfterValidation` / `gradeFromScore` 完全废弃**：新架构降级走 `padMissingAuditRowsAsFail` + `scoreFromAudit`，不需要这两个老函数。**§11 步骤 7：删除函数 + 单测**。
- **监控 reject 率**：通过 `RunLogSummary.audit_incomplete` 字段（§9.3）便于后续分析。
- **极端 case：audit_table 完全为空（AI 一行都没填）**：`padMissingAuditRowsAsFail` 把所有 N×13+5 项都补成 fail，`scoreFromAudit` 算出 0 分（除了维度全 n-a 的 corner case）。verdict 含警告标注。这种情况下分数在 0 分附近、grade=C、不合格——和"无法评分"语义等价但不污染数据类型。

### 7.2 rescore 特殊处理

rescore 路由接收 `body.requirements`（用户采纳的修订版，权威 N）+ `originalRequirements`（对照原文）。AI 在新 SKILL.md 下仍然会重新抽取 requirements 输出到 `result.extraction.requirements`——**抽取数 N' 可能不等于用户传入的 N**（例如 AI 把一条需求拆成两条）。

**决策**：`validateAuditCompleteness` 的 `reqCount` 用 **`body.requirements.length`**（用户视角的真理之源），不是 AI 重抽的 `result.extraction.requirements.length`。

```ts
// rescore route：
const reqCount = body.requirements.length;
const c = validateAuditCompleteness(audit, reqCount);
```

如果 AI 重抽的 N' ≠ N，而 audit_table 行数按 N' 输出，那 `validateAuditCompleteness` 会判定 missing/extra → 走降级路径（§7.1.1），不强制 reject。

### 7.3 错误响应一致性

- audit 不完整 → 200 + `meta.audit_incomplete: true`（不再 500）
- 现有 NO_DOCUMENT / UNRECOGNIZED_FORMAT → 不变（仍 400）
- 现有 JSON parse 失败 → 不变（仍 500）

---

## 8. 前端

### 8.1 不变的部分

- `app/page.tsx`、`components/ResultsView.tsx`、`components/IssueList.tsx`、`components/ReviewWorkbench.tsx` 全部**零改动**
- `result.scoring.issues[]` 渲染逻辑保持
- `result.scoring.total_score` / `grade` / `dimensions` 渲染逻辑保持

### 8.2 类型同步

`lib/types.ts` 加 `AuditEntry` / `AuditVerdict`，并在 `FullResult` 类型（注意：当前实际类型名是 `FullResult` 不是 `Result`，见 `lib/types.ts:67`）加 `audit_table?: AuditEntry[]`（可选，旧 runlog 不带也兼容）。前端不消费 `audit_table` 字段。

### 8.3 后续可选迭代（不在本期范围）

将来可加 `components/AuditHeatmap.tsx`：渲染 N 行 × 13 列网格 + 5 列全局，绿/红/灰三色，让用户一眼看出哪些项 fail。本期不做。

---

## 9. 兼容性 + 可观测性

### 9.1 历史 runlog 兼容

- 历史 runlog 不带 audit_table：前端按现有逻辑渲染（仅 issues 列表），不报错。
- 新 runlog 带 audit_table：写进 RunLog 的 `result` 字段（已是 unknown 类型，无 schema 强制），前端可见但不消费。

### 9.2 RunLog.result 字段

`lib/runLog.ts:42` 的 `result: unknown` 容纳新增的 `audit_table` 字段，无需类型改动。

### 9.3 RunLogSummary 增强（监控用，本次新增）

为了支持 §10.4 G2 "100% 真实运行 audit_table 行数 = N×13+5（监控 reject 率，> 5%）" 这个验收标准，给 `RunLogSummary` 加可选监控字段：

```ts
// lib/runLog.ts:51-63 RunLogSummary 加：
audit_row_count?: number;      // 实际 audit_table 行数（0 或缺失代表 AI 未输出）
audit_fail_count?: number;     // verdict==fail 行数
audit_incomplete?: boolean;    // 是否走了降级路径
```

`writeRunLog` 在写 summary 时从 `RunLog.result.audit_table` 提取上述字段。这样运维只需扫 summary 就能算 reject 率，不需要打开每个 RunLog 的全文。

### 9.4 现有 logs 列表 UI

`/logs` 页面如果展示这些字段，**本期不改 UI**——字段先在 summary 文件里有，后续可视化迭代再说。

---

## 10. 测试策略

### 10.1 单测（vitest，目标 30+ tests）

新增 `lib/auditTable.test.ts`：

**validateAuditCompleteness**:
- N=2 完整 31 行 → ok
- N=0 时只允许全局 5 行 → 5 行 ok / 4 行 missing / 6 行 extra
- 缺 (seq=1, #5) 一行 → missing=1
- 多 (seq=3, #1)（seq 越界） → extra=1
- verdict 是 "Pass"（大写）而不是 "pass" → invalid=1
- verdict 是 "ok" 等无效枚举值 → invalid=1
- checklist 是 "#14"（超出 13 项闭集） → extra/invalid（按实现选其一）
- 同一 (seq, checklist) 重复 2 次 → extra=1
- audit 完全为空 [] → 全部 missing

**scoreFromAudit**:
- 全 pass → 100 分
- 全 fail → 0 分
- 全 n-a → 100 分（每维度 max）
- 维度 1 全 fail，其他全 pass → 70 分
- 取整：35 × 9/11 = 28.6 → 29（验证 §4.3 Run 1 D2）
- 取整：35 × 8/11 = 25.45 → 25
- 取整：35 × 7/11 = 22.27 → 22
- 维度内 pass + fail + n-a 混合（如 D4 的 4 pass / 1 fail / 2 n-a → 15 × 4/5 = 12）
- N=0 特殊处理 → total_score = 0（按 §4.5 边界规则）
- dimensions[].comment 模板格式："X 项 Y pass / Z fail / W n-a"

**deriveIssuesFromAudit**:
- 1 fail → 1 issue（含 seq / checklist_item / problem=evidence；quote/rewrite 留空）
- 5 pass + 3 fail → 3 issues
- 全 pass → 空数组

**reconcileAuditAndIssues**:
- audit 3 fail, issues 3 条对应 → ok
- audit 3 fail, issues 2 条 → missingIssues=1
- audit 3 fail, issues 4 条（多 1 孤儿） → orphanIssues=1
- issue 有 checklist_item 但 audit 中找不到对应 fail 行（孤儿 seq=999） → orphanIssues=1
- issue.checklist_item 缺失但能按 (seq, problem) 匹配上 → ok（不算孤儿）
- issue.checklist_item 缺失且无法匹配 → orphanIssues=1（warning 提示需检查）

**syncAuditAfterIssueDrop**:
- 剔除 1 issue（含 checklist_item）→ 精确匹配，对应 audit 行 fail → pass
- 剔除 issue 没 checklist_item，但 problem 文本能反查 audit.evidence → 模糊匹配成功
- 剔除 issue 没 checklist_item 且无法模糊匹配 → 原样返回 + console.warn
- 剔除 1 issue 但 audit 已经是 pass（防御性测试） → 原样返回不重复改
- syncAfterDrop 之后立刻 reconcileAuditAndIssues：dropped issue 不在 kept 中、对应 audit 已 pass → reconcile 应 ok

**padMissingAuditRowsAsFail**（新）:
- N=2 但 AI 只输出 25 行 → padded 后 31 行；缺的 6 行 verdict=fail / evidence 含 "AI 未输出该项"
- audit 完全为空（AI 一行没填）→ padded 31 行全 fail
- 已有 31 行（complete）→ 原样返回不变
- 重复调用 idempotent（pad 后再 pad 不会再补）

**synthesizeVerdict**（新）:
- 正常分数 + 非空 qualitative → "总分 39 分，不合格。{qualitative}"
- 满分 + 空 qualitative → "总分 100 分，优秀。"
- 0 分 + 非空 qualitative → "总分 0 分，不合格。{qualitative}"
- 非常空（qualitative 全是空白字符）→ 等同空字符串处理，仅返回数字部分
- qualitative 含 "总分 XX 分"（违规）→ 软校验截断，仅保留数字部分（避免重复）
- qualitative 含 "S/A/B/C 等级" 关键词（违规）→ 同上软校验

### 10.2 集成测试

新增 `app/api/score/route.test.ts`（如已有则扩展）：
- AI mock 返回完整 audit_table + verdict_qualitative → 走步骤 A-E 所有路径，total_score 来自 audit；最终 verdict 是合成的"总分 X 分，{label}。{qualitative}"
- AI mock 返回完整 audit_table + 空 verdict_qualitative → verdict 仅数字部分
- AI mock 返回**缺失** audit_table 字段（顶层 key 不存在）→ 降级路径：所有 31 项 padded 为 fail，total_score 在 0 分附近，grade=C，verdict 含 ⚠ 警告标注；前端按 [0, 100] 数据正常渲染
- AI mock 返回 audit 但只填 25/31 行 → padded 后 31 行，缺的 6 行计 fail，分数偏低但合理
- AI mock 返回 audit 完整 + dropped issues → sync + reconcile + 重算分数
- AI mock 不小心填了 total_score / dimensions（违规字段）→ 代码忽略 AI 填的值，仅用 audit 计算
- AI mock 的 verdict_qualitative 含 "总分 X 分" → synthesizeVerdict 软校验截断不重复

### 10.3 现有单测处理

- `lib/sanitize.test.ts`、`lib/synthesizeDoc.test.ts`：保留并通过。
- `lib/validateIssue.test.ts`：删除针对 `rescoreAfterValidation` / `gradeFromScore` 的测试用例（这两个函数在新架构下被删除）；保留 `validateIssues` 自身的单测（约 18 个 case，覆盖 #5/#7/#8/#11 等校验规则）。

### 10.4 集成验证（手动跑真实 doc）

跑 test-doc.txt 走完整 score → rescore 流程：
- **Run 1**: 验证 audit_table 行数 == 31，total_score 应**明显低于**当前旧公式的 50（揭示之前漏报，预期 ~25-35 分）
- **Run 2（全采纳）**: 验证 audit_table 多数项 pass，total_score ≥ 90
- **Gap**: ≥ +50（验证"采纳改进点必涨"自洽性）

### 10.5 验收阈值

- **G1 评分自洽性**：Run 2 total_score ≥ 90（除非 proposal 被人为改坏）
- **G2 强制覆盖率**：本期连续 10 次真实运行中，audit_incomplete 比例 ≤ 10%；如果 > 10%，回到 SKILL.md 重写阶段
- **G3 评分公式翻转效果**：Run 1 新公式分数 ≤ 旧公式分数（揭示漏报项），不强制具体阈值；关键 KPI 是 G1
- **G4 graceful degradation**：手动构造一次 audit 不完整的 mock 响应，验证用户仍然能拿到 issues + proposals（不是 500 空响应）

---

## 11. 落地步骤

| # | 任务 | 输出 | 依赖 |
|---|---|---|---|
| 1 | `lib/types.ts` 加 `AuditEntry` / `AuditVerdict`；在 `FullResult` 类型加 `audit_table?: AuditEntry[]`（注意是 `FullResult` 不是 `Result`） | types.ts | - |
| 2 | `lib/auditTable.ts` 新建，含 §3.3 常量 + §6.1 七个函数（validateAuditCompleteness / scoreFromAudit / synthesizeVerdict / deriveIssuesFromAudit / reconcileAuditAndIssues / syncAuditAfterIssueDrop / padMissingAuditRowsAsFail） | auditTable.ts | 1 |
| 3 | `lib/auditTable.test.ts` 新建，30+ 单测覆盖 §10.1 全部场景 | auditTable.test.ts | 2 |
| 4a | `SKILL.md` 起草：Step 3 改写 + Step 5 整章替换为单段说明（"评分由代码完成"） + 输出 schema 替换为纯内容版（删 scoring 数字字段，加 verdict_qualitative） + 自检加 4 项（含"不允许填评分字段"） | SKILL.md draft | - |
| 4b | `SKILL.md` 字数核对：用 `wc -c` 实测最终 ≤ 12500 字节（净增量 ~+340 字符，<3%）；和现有 5 铁律 / 闭集模糊词 / 禁敷衍措辞章节不冲突 | - | 4a |
| 5 | `app/api/score/route.ts` 集成 §7.1 步骤 A-E（代码合成 scoring，含 graceful degradation 路径） | score/route.ts | 2, 4b |
| 6 | `app/api/rescore/route.ts` 同 5，注意 `reqCount` 用 `body.requirements.length`（§7.2） | rescore/route.ts | 2, 4b |
| 7 | 清理 `lib/validateIssue.ts`：**删除** `rescoreAfterValidation` 和 `gradeFromScore` 函数（新架构不再需要），同步删除其单测；**保留** `validateIssues` 用于 5/6 的 issue 误报剔除 | validateIssue.ts 简化 | 2, 5, 6 |
| 8 | `lib/runLog.ts` 给 `RunLogSummary` 加 `audit_row_count` / `audit_fail_count` / `audit_incomplete` 三个可选字段，`writeRunLog` 写入 | runLog.ts | 1 |
| 9 | `npm test` + `npx tsc --noEmit` 全绿 | - | 1-8 |
| 10 | 集成测试 §10.2：mock 完整 audit / mock 不完整 audit 两条路径都跑通 | - | 9 |
| 11 | 手动跑真实复测，验证 G1/G2/G3/G4（§10.5） | runlog 对比 | 10 |
| 12 | 更新 MEMORY.md "A3 重设计核心未决问题" 标记已解决，附 Run 1/Run 2 实际数据 | MEMORY.md | 11 |

### 11.1 实施注意事项

- 步骤 7 的 dead-code 清理：新架构下 `rescoreAfterValidation` 和 `gradeFromScore` 完全无用——降级路径用 `padMissingAuditRowsAsFail` + `scoreFromAudit` 算出真实 [0, 100] 分数（AI 已经不输出分数，旧的 fallback-to-AI-score 路径无对象）。**直接删除函数 + 单测**。
- 步骤 4b 的核对：用 `wc -c .skills/presales-full-review/SKILL.md` 实测大小。
- 步骤 11 的"手动跑真实复测"使用项目根目录的 `test-doc.txt`，结果对比写到本 spec 的"附录 14: 实际复测数据"（实施完成后回填）。
- **国电南瑞事故复测**：步骤 11 还需要复跑一次 `国电南瑞集团---项目定制需求确认单2026-4-28.docx`（路径见用户上传记录）。验证 9 需求 / 13K 字符大型 doc 不再返回 `total_score=0` 这种空指针类问题——audit_table 应该完整或正确触发降级。

---

## 12. 风险与回退

| 风险 | 概率 | 影响 | 缓解 |
|---|---|---|---|
| AI 不按 schema 输出 audit_table（漏行/多行） | 中 | 走降级路径，分数可信度下降 | §7.1.1 graceful degradation 保留 AI 已生成内容；监控 reject 率（G2） |
| AI 在 audit 里把 fail 写成 pass（敷衍） | 低 | 评分虚高 | validateIssue 后置校验仍然兜底剔除明显违规；抽样人工复查 |
| AI 在 audit 里把 pass 写成 fail（过严） | 中 | 评分虚低 | proposal 改写后再走一次 audit（rescore 流程会暴露），用户复评时能看到 |
| 维度归属表拍错 | 中 | 某项归错维度，分数偏移 | 单测覆盖 §10.1 + 真实复测时人工抽查；常量改起来便宜 |
| token 溢出（N 很大的极端 doc） | 低 | 输出截断 | 监控 finishReason；如果出现，临时降级到 2-call 拆分 |
| validateIssue 剔除 issue 后 audit 没同步 | 中 | 评分内部不一致 | `syncAuditAfterIssueDrop` + reconcile 单测 + 集成测试 §10.2 |
| AI 不小心仍然填了 scoring 字段（违反 D7） | 中 | 浪费 token，但代码会忽略 | SKILL.md 自检明确禁止；代码侧 schema 不消费 AI 填的 scoring 字段 |
| AI 的 verdict_qualitative 含数字或等级（违反约束） | 中 | verdict 显得重复"总分 39 分。总分 50 分..." | SKILL.md 明示禁规；代码做软校验（含 "总分" "S/A/B/C" 等关键词时截断或丢弃 qualitative，仅用数字部分） |
| rescore 时 AI 重抽 N' ≠ 用户 N | 中 | audit 行数与用户预期不符 | §7.2 用 `body.requirements.length` 作真理之源 |
| 现有 issue.checklist_item 字段 AI 不填 → sync 失效 | 低 | 部分 dropped issue 不能同步回 audit | sync 实现含模糊匹配兜底；reconcile 警告 |
| SKILL.md 改写后破坏现有 5 铁律 / 闭集模糊词章节 | 中 | 改写质量倒退 | 步骤 4b 字数+冲突核对；保留旧章节不动 |

### 12.1 回退路径

如果上线后发现评分体系崩坏（比如 G1 ≥ 90 阈值无法稳定达成）：

**Tier 1（部分回退，让代码不再合成评分）**：把 §7.1 步骤 C 的"代码合成 scoring"在所有路径都跳过 + 让 SKILL.md 临时再让 AI 填 scoring 字段（需要 git restore 一份 SKILL.md 的旧 Step 5 章节、把 schema 改回含 scoring）+ git restore `rescoreAfterValidation` / `gradeFromScore` 函数及其单测。综合代码改动 60-100 行，≤ 1 天工作量。

**Tier 2（彻底回退）**：git revert 本期所有 commit。回到本 spec 实施前的状态。

回退成本：Tier 1 ≤ 1 天，Tier 2 ≤ 1 小时（git revert）。

### 12.2 SKILL.md 重写质量保险

由于 SKILL.md 改写是高风险动作（牵动整个 prompt 行为），落地前**必须**做对照验证：

1. 改写前后各跑一次 test-doc.txt → 对比 issue 数量、扣分点、grade
2. 如果改写后 Run 1 issue 减少超过 30%（说明 AI 现在反而更松了），回到 SKILL.md 微调
3. 如果改写后 finishReason 出现 "length"（输出截断），说明 audit 把 token 挤爆了，需要降低 issues 上限或拆 schema

这一步纳入 §11 步骤 4b 的核对范围。

---

## 13. 附录：决策记录

| ID | 决策 | 选项 | 选择 | 理由 |
|---|---|---|---|---|
| D1 | n-a 处理 | (a) 排除分母 / (b) 算 fail / (c) 算 pass | (a) | "不适用就不扣"逻辑一致 |
| D2 | 全 n-a 维度 | (a) max / (b) 0 / (c) 维度减重 | (a) | grade 阈值恒定，简单 |
| D3 | 单项权重 | (a) 维度内均权 / (b) 拍精细权重 | (a) | YAGNI，维度间已分优先级 |
| D4 | 取整 | (a) 维度各 round / (b) sum 后 round | (a) | 误差小，可读性好 |
| D5 | grade 阈值 | (a) 不变 / (b) 重新校准 | (a) | 不动 UI，复评对比仍有意义 |
| D6 | AI 输出错位 | (a) 直接 reject / (b) 代码补 fail/pass / (c) graceful degradation | (c) | 保留用户已付的 token 工作；明示降级；spec review 后修订 |
| D7 | 评分字段所有权 | (a) AI 填代码不动 / (b) AI 填代码覆盖 / (c) AI 不输出代码合成 | (c) | 国电南瑞事故印证 AI 评分能力不可信；schema 删除评分字段，结构上让 AI 不可能填 0 |
| D8 | 前端是否加热力图 | (a) 加 / (b) 不加 | (b) | YAGNI，本期只做后端 |
| D9 | 单步 vs 多步 AI 调用 | (a) 单步带 audit / (b) 拆 2 步 | (a) | 不增加 token / 延迟 |
| D10 | 维度归属（#G #H #I #J #K） | 见 §3.3 表格 | 见表 | 语义最贴近 |
| D11 | rescore 时 reqCount 来源 | (a) AI 重抽的 / (b) body.requirements.length | (b) | 用户视角真理之源；§7.2 |
| D12 | issue.checklist_item 缺失时 sync 行为 | (a) 不动 + warn / (b) 模糊匹配 problem 文本 | (a) + (b) 兜底 | sync 优先精确匹配，缺失时模糊匹配 |
| D13 | RunLogSummary 监控字段 | (a) 加 audit_*  字段 / (b) 不加 | (a) | 满足 G2 监控可观测性 |
| D14 | 降级路径分数来源 | (a) AI 自算（旧方案） / (b) sentinel 值 -1 / (c) 缺失行按 fail 计入 | (c) | (b) 会污染前端 UI（破坏"前端零改动"承诺）；(c) 让分数留在 [0, 100]，前端无需感知降级，verdict 文案告诉用户 |
| D15 | rescoreAfterValidation / gradeFromScore | (a) 保留作降级专用 / (b) 删除 | (b) | 新架构降级用 sentinel，这俩函数无用武之地 |
| D16 | verdict 是否拆 qualitative + numeric | (a) 全 AI / (b) 全代码 / (c) AI 出定性，代码加数字 | (c) | 数字必须确定，定性允许 AI flair |
