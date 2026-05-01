# audit_table 重设计：从稀疏 issues 到稠密清单审查

| | |
|---|---|
| **日期** | 2026-05-01 |
| **状态** | 待 spec review + 用户终审 |
| **作者** | brainstorming session |
| **范围** | SKILL.md prompt + lib/auditTable.ts (新) + lib/types.ts + score / rescore route + 单测；前端 UI 不变 |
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

**D6. AI 输出错位时直接 reject**：不静默"代码兜底补 fail"，因为那等于"AI 漏报由代码兜底"，回到老问题。AI 漏行就让用户重传——把"AI 必须输出完整"变成硬要求。

**D7. AI 算的 total_score / dimensions[].score 被代码覆盖**：AI 在响应里仍然填这些字段（保持 schema 兼容），但代码侧 `scoreFromAudit` 重新计算后覆盖 AI 的值。AI 算错也不影响最终分数。

### 4.3 Run 1 / Run 2 验算

**Run 1**（推测 audit_table 分布，本 doc N=2，total = 2×13+5 = 31 行）：

| 维度 | 适用项 (pass / fail / n-a) | 公式 | 得分 |
|---|---|---|---|
| 1 业务场景（30） | 0 / 8 / 0 | 30 × 0/8 | 0 |
| 2 规则完整性（35） | 9 / 1 / 0 | 35 × 9/10 | 32 |
| 3 步骤可执行（20） | 1 / 2 / 3 | 20 × 1/3 | 7 |
| 4 边界异常（15） | 0 / 3 / 4 | 15 × 0/3 | 0 |
| | total | | **39** |

实际 Run 1（旧公式）= 40，新公式 = 39，吻合 ±5 容差。

**Run 2（全采纳，假设 proposal 让 #1/#2/#3/#4/#7/#8/#10/#11 全 pass，#K 还没修）**：

| 维度 | 适用项 (pass / fail / n-a) | 得分 |
|---|---|---|
| 1（30） | 8 / 0 / 0 | 30 |
| 2（35） | 10 / 0 / 0 | 35 |
| 3（20） | 3 / 0 / 3 | 20 |
| 4（15） | 6 / 1 / 1 (#K 未修) | 13 |
| | total | **98** |

→ 全采纳后 98 分，与"50 分应该有 50 分得分道理，改进点采纳后必涨到 90+"完全自洽。✓

### 4.4 边界 case

- **N=0**（识别不到任何需求）：audit_table 只有全局 5 行，按公式正常算。但 SKILL.md 里"N=0 时所有维度 0 分"的特殊规则保留 → 即使全局 5 行 pass，也给 0。
- **维度内全 n-a**：满分（D2）。
- **AI 输出 audit 行数不对**：reject（D6）。

---

## 5. AI 输出 schema 改动

### 5.1 完整输出 schema

```json
{
  "extraction": { "project_name": "...", "delivery_date": "...", "client_contact": {...}, "requirements": [...] },
  "audit_table": [
    { "seq": 1, "checklist": "#1", "verdict": "fail", "evidence": "原文未指定操作主体" },
    { "seq": 1, "checklist": "#2", "verdict": "fail", "evidence": "..." },
    ...
    { "seq": 0, "checklist": "#K", "verdict": "fail", "evidence": "全文未给可量化验收标准" }
  ],
  "scoring": {
    "total_score": 39,
    "grade": "C",
    "grade_label": "不合格",
    "dimensions": [
      { "name": "业务场景完整性", "score": 0, "max": 30, "comment": "8/8 项 fail" },
      { "name": "规则完整性", "score": 32, "max": 35, "comment": "10 项中 9 pass" },
      ...
    ],
    "verdict": "...",
    "issues": [
      { "seq": 1, "checklist_item": "#1", "type": "missing_rule", "priority": "高",
        "quote": "原料基础信息增加文本字段「过敏源」", "problem": "操作主体不明确", "rewrite": "由..." }
      // 必须和 audit_table 的所有 verdict==fail 行一一对应
    ]
  },
  "proposals": [...]
}
```

### 5.2 SKILL.md 主要改写点

**Step 3 改写**：从「逐项检查 → 失败的项报 issue」改成「逐项检查 → 输出 audit_table 一行 → 如果 fail 再追加一条 issue」。明确告知"AI 必须输出 N×13+5 行 audit_table，少一行即 reject"。

**Step 5 评分改写**：删掉旧扣分表（4 个维度的扣分细则），换成得分公式说明（§4.1）。明确告知"代码侧会重新计算 total_score / dimensions[].score 覆盖 AI 的输出"，AI 仍然填这些字段保持 schema 一致性，但 AI 自己算错也不影响。

**自检清单更新**：在最后的 10 条自检里加：
- "audit_table 行数 = 需求数 × 13 + 5？少一行回去补"
- "audit_table 中 verdict==fail 行数 == issues 数？不等就回去对账"

**输出量约束更新**：
- 加 `audit_table[]` 总上限 = N×13+5 行（精确）
- 加 `audit.evidence` ≤ 50 字符
- issues 上限保持 ≤ 60 条

### 5.3 token 预算

audit_table 估算：
- 每行 ~80 字符（JSON 含字段名 + 值 + 引号 + 标点）
- N=2: 31 行 × 80 = 2480 字符 ≈ 1240 token
- N=10: 135 行 × 80 = 10800 字符 ≈ 5400 token

加上 issues、proposals、extraction，N=2 总输出 ~4000 token，仍在 8000 max_tokens 内。N=10 极端 case 可能溢出，需要监控；当前真实文档 N 多为 2-5，安全。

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
  comment: string;  // 自动生成（如 "10 项中 9 pass / 1 fail"）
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
export function syncAuditAfterIssueDrop(
  audit: AuditEntry[],
  droppedIssues: { seq: number; checklist_item?: string }[],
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
const audit = result.audit_table;
const reqCount = result.extraction?.requirements?.length ?? 0;
const c = validateAuditCompleteness(audit, reqCount);
if (!c.ok) {
  return finalize(
    NextResponse.json({
      error: `AI 输出 audit_table 不完整：缺失 ${c.missing.length} 项，多余 ${c.extra.length} 项。请重试。`,
      runId,
    }, { status: 500 }),
    { error: `audit incomplete: missing=${c.missing.length}, extra=${c.extra.length}` }
  );
}

// 步骤 B：现有 validateIssue 校验（保留，但加 audit 同步）
const { kept, dropped } = validateIssues(scoring.issues, requirements);
scoring.issues = kept;
let workingAudit = audit;
if (dropped.length > 0) {
  workingAudit = syncAuditAfterIssueDrop(audit, dropped.map(d => d.issue));
  // 同步把对应 audit 行的 verdict 从 fail 翻到 pass
}

// 步骤 C：用 audit 重新算分（新增，覆盖 AI 自己算的分）
const computed = scoreFromAudit(workingAudit, reqCount);
scoring.total_score = computed.total_score;
scoring.grade = computed.grade;
scoring.grade_label = computed.grade_label;
scoring.dimensions = computed.dimensions;

// 步骤 D：audit ↔ issues 对账（新增，仅警告不阻断）
const reconcile = reconcileAuditAndIssues(workingAudit, scoring.issues);
if (!reconcile.ok) {
  console.warn(`[score] audit/issues 对账失败:`, reconcile.warnings);
  // 不影响响应，但写入 runlog 便于事后分析
}

// 步骤 E：保留 verdict 末尾的"代码校验"摘要
if (dropped.length > 0) {
  scoring.verdict += ` [代码校验：剔除 ${dropped.length} 条违规扣分，分数已重算]`;
}
```

### 7.2 rescore 特殊处理

rescore 接收 `originalRequirements`（首评原文）+ `requirements`（用户采纳的修订版）。SKILL.md 在 rescore 模式下需要让 AI 输出 audit_table 时**只针对修订版**评估，不重复扣"修订版已修复的项"。这本身已经在现有 `synthesizeDocText` 通过对照展示实现，audit_table 只是顺势新增覆盖。

### 7.3 错误响应一致性

- audit 不完整 → 500 with reason "audit_table 不完整"
- 现有 NO_DOCUMENT / UNRECOGNIZED_FORMAT → 不变
- 现有 JSON parse 失败 → 不变

---

## 8. 前端

### 8.1 不变的部分

- `app/page.tsx`、`components/ResultsView.tsx`、`components/IssueList.tsx`、`components/ReviewWorkbench.tsx` 全部**零改动**
- `result.scoring.issues[]` 渲染逻辑保持
- `result.scoring.total_score` / `grade` / `dimensions` 渲染逻辑保持

### 8.2 类型同步

`lib/types.ts` 加 `AuditEntry` / `AuditVerdict`，并在 `Result` 类型加 `audit_table?: AuditEntry[]`（可选，旧 runlog 不带也兼容）。前端不消费 `audit_table` 字段。

### 8.3 后续可选迭代（不在本期范围）

将来可加 `components/AuditHeatmap.tsx`：渲染 N 行 × 13 列网格 + 5 列全局，绿/红/灰三色，让用户一眼看出哪些项 fail。本期不做。

---

## 9. 兼容性

- **历史 runlog 不带 audit_table**：前端按现有逻辑渲染（仅 issues 列表），不报错。
- **新 runlog 带 audit_table**：写进 RunLog 的 `result` 字段（已是 unknown 类型，无 schema 强制），前端可见但不消费。
- **runLog.ts 不需要改**（result 字段已是 unknown）。

---

## 10. 测试策略

### 10.1 单测（vitest，目标 25+ tests）

新增 `lib/auditTable.test.ts`：

**validateAuditCompleteness**:
- N=2 完整 31 行 → ok
- 缺 (seq=1, #5) 一行 → missing=1
- 多 (seq=3, #1)（无效 seq） → extra=1
- verdict 是 "ok" 而不是 "pass" → invalid=1
- N=0 时只允许全局 5 行

**scoreFromAudit**:
- 全 pass → 100 分
- 全 fail → 0 分
- 全 n-a → 100 分（每维度 max）
- 维度 1 全 fail，其他全 pass → 70 分
- 取整正确（35 × 9/10 = 31.5 → 32）
- N=0 特殊处理 → 0 分

**deriveIssuesFromAudit**:
- 1 fail → 1 issue
- 5 pass + 3 fail → 3 issues

**reconcileAuditAndIssues**:
- audit 3 fail, issues 3 条对应 → ok
- audit 3 fail, issues 2 条 → missingIssues 1
- audit 3 fail, issues 4 条（多 1 孤儿） → orphanIssues 1

**syncAuditAfterIssueDrop**:
- 剔除 1 issue → 对应 audit 行 fail → pass
- 剔除 issue 找不到对应 audit 行 → 不报错，原样返回

### 10.2 现有单测保留

`lib/validateIssue.test.ts`、`lib/sanitize.test.ts`、`lib/synthesizeDoc.test.ts` 全部保留并通过。

### 10.3 集成验证（手动跑真实 doc）

跑 test-doc.txt 走完整 score → rescore 流程：
- Run 1: 验证 audit_table 行数 == 31，total_score 与"扣分公式"差距 ≤ 5 分
- Run 2（全采纳）: 验证 audit_table 多数项 pass，total_score ≥ 90
- Gap: 至少不小于 +30（不再是当前的 +8 或更早的 +42）

### 10.4 验收阈值

- **G1 评分自洽性**：Run 2 total_score ≥ 90（除非 proposal 被人为改坏）
- **G2 强制覆盖率**：100% 的真实运行 audit_table 行数 = N×13+5（监控 reject 率，> 5% 视为 SKILL.md 描述不清，需重写）
- **G3 评分公式翻转**：Run 1 total_score 比旧公式高 / 低不超过 5 分（容差以内即认为公式合理）

---

## 11. 落地步骤

| # | 任务 | 输出 | 依赖 |
|---|---|---|---|
| 1 | `lib/types.ts` 加 `AuditEntry` / `AuditVerdict`，加 `Result.audit_table?: AuditEntry[]` | types.ts | - |
| 2 | `lib/auditTable.ts` 新建，含常量 + 5 个函数 | auditTable.ts | 1 |
| 3 | `lib/auditTable.test.ts` 新建，25+ 单测 | auditTable.test.ts | 2 |
| 4 | `SKILL.md` 改写：Step 3 / Step 5 / 自检 / 输出 schema / 输出量约束 | SKILL.md | - |
| 5 | `app/api/score/route.ts` 集成 5 个新步骤 | score/route.ts | 2, 4 |
| 6 | `app/api/rescore/route.ts` 集成同上 | rescore/route.ts | 2, 4 |
| 7 | `validateIssue` 联动 `syncAuditAfterIssueDrop` | route 改动包含 | 2, 5, 6 |
| 8 | `npm test` + `tsc` 全绿 | - | 1-7 |
| 9 | 手动跑真实复测，验证 G1/G2/G3 | runlog 对比 | 8 |
| 10 | 更新 MEMORY.md（"A3 重设计核心未决问题"标记已解决） | MEMORY.md | 9 |

---

## 12. 风险与回退

| 风险 | 概率 | 影响 | 缓解 |
|---|---|---|---|
| AI 不按 schema 输出 audit_table（漏行/多行） | 中 | reject 用户体验差 | 改 SKILL.md 强化 schema 约束 + monitor 真实 reject 率 + 必要时加重试 |
| AI 在 audit 里把 fail 写成 pass（敷衍） | 低 | 评分虚高 | validateIssue 后置校验仍然能兜底剔除明显违规；抽样人工复查 |
| 维度归属表拍错 | 中 | 某项归错维度，分数偏移 | 单测覆盖 + 真实复测时人工抽查；常量改起来便宜 |
| token 溢出（N 很大的极端 doc） | 低 | 输出截断 | 监控 finishReason；如果出现，临时降级到 2-call 拆分 |
| validateIssue 剔除 issue 后 audit 没同步 → 评分混乱 | 中 | 数据不一致 | `syncAuditAfterIssueDrop` 单测 + 集成测试 |

### 12.1 回退路径

如果上线后发现评分体系崩坏（比如 G1 ≥ 90 阈值无法稳定达成）：

1. 先回退 `app/api/score/route.ts` 和 `app/api/rescore/route.ts` 的步骤 C（不用 audit 重新算分），让 AI 自己的 total_score 生效
2. 保留 audit_table 仅作为审计字段，不影响最终分数
3. 把"漏报"问题继续用代码侧 `validateIssue` 兜底（现状）

回退成本：~10 行代码改动，1 次部署。

---

## 13. 附录：决策记录

| ID | 决策 | 选项 | 选择 | 理由 |
|---|---|---|---|---|
| D1 | n-a 处理 | (a) 排除分母 / (b) 算 fail / (c) 算 pass | (a) | "不适用就不扣"逻辑一致 |
| D2 | 全 n-a 维度 | (a) max / (b) 0 / (c) 维度减重 | (a) | grade 阈值恒定，简单 |
| D3 | 单项权重 | (a) 维度内均权 / (b) 拍精细权重 | (a) | YAGNI，维度间已分优先级 |
| D4 | 取整 | (a) 维度各 round / (b) sum 后 round | (a) | 误差小，可读性好 |
| D5 | grade 阈值 | (a) 不变 / (b) 重新校准 | (a) | 不动 UI，复评对比仍有意义 |
| D6 | AI 输出错位 | (a) reject / (b) 代码补 fail / (c) 代码补 pass | (a) | 不让 AI 偷懒 |
| D7 | total_score 来源 | (a) 用 AI 的 / (b) 代码覆盖 | (b) | AI 算错不影响最终分 |
| D8 | 前端是否加热力图 | (a) 加 / (b) 不加 | (b) | YAGNI，本期只做后端 |
| D9 | 单步 vs 多步 AI 调用 | (a) 单步带 audit / (b) 拆 2 步 | (a) | 不增加 token / 延迟 |
| D10 | 维度归属（#G #H #I #J #K） | 见 §3.3 表格 | 见表 | 语义最贴近 |
