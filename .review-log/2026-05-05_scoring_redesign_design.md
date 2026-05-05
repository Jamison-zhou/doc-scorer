# 评分系统重设计 · Design Spec

**日期**: 2026-05-05
**状态**: design 阶段（用户已确认 Q1-Q8 八个决策点 + 整体 design）
**对应 memory**: `project_a3_critical_open_question.md` — A3 重设计核心未决问题

---

## 1. 背景与问题

### 1.1 现状

报告页 hero 区展示一个圆环 dial，包含三个**互不相关**的信号挂在一起：

| 信号 | 来源 | 性质 |
|---|---|---|
| 大字 "18 项问题" | `report.meta.total_issues`，D0 themes flatMap 出的 items 数 | 事实计数 |
| 圆环填充百分比 | `100 - (high*8 + mid*3 + low*1)`，clamp 0-100 | 本地线性扣分 |
| "D 级" 文本 | LLM 在 holistic.closing 字符串里产的 `评级 X 级`，前端 regex 抠出来 | LLM 拍脑袋 |

### 1.2 问题

- **三个信号互相对不上**：截图里 "18 项 / D 级" 看似合理，只是因为 18 项很多 + LLM prompt 风格刻意调成"锐利不留余地"，**两个信号偶然对齐**。代码层面没有保证。
- **LLM 漂移导致同等级内分数抖动**：复评 52/B 比旧 baseline 58/B 还差（A3 memory 记录），是因为 LLM 凭感觉给等级、温度高时漂移。
- **小文档不公平**：1 需求文档天然比 10 需求文档少出 issue，绝对扣分对小文档反而宽松。
- **不可解释**：用户看到 "D 级" 不知道为什么是 D，没有扣分溯源。

### 1.3 用户原话锚定

- "评分现在是怎么评分的" — 用户对当前评分逻辑不透明
- "份数还是要的，只是要重新规划一下具体怎么打分" — 保留 0-100 分 + A/B/C/D 等级，只重做计算逻辑
- "10 个需求 vs 1 个需求，问题数量本就不一样" — 必须按规模归一化
- "能不能用指数衰减" — 探讨非线性映射（最终选定分段线性）
- "报价、交付物、验收标准、工作量、里程碑这些无所谓了" — 完整度字段缩到 3 项

---

## 2. 目标

1. **可重放**：同一份 docx 跑两次，分数一致（公式部分）。
2. **可解释**：用户能看见"为什么是 70 分"，每一步扣分有出处。
3. **规模无关**：10 需求文档和 1 需求文档质量相当时，分数也相当。
4. **保留 LLM 全局判断**：LLM 仍然能表达"虽然 issue 多但主线扎实"这类质性信号，但只能微调（±5），不能颠覆。
5. **UI 不大改**：保留圆环视觉锚点，老用户认得出"还是那个评分卡"。

## 3. 非目标

- 不改 D1 numeric 规则。
- 不动 adoption_rate / prev_run_id 链路（已完成）。
- 不引入 D2-D8 detector（P5 简化阶段砍掉的 6 个）。
- 不做"维度雷达图"等额外可视化。

---

## 4. 评分模型

### 4.1 总览

**两层混合**：本地公式（加权缺陷密度 + 完整度）算基础分 → LLM 微调 ±5 → 等级映射。

```
D0 holistic LLM
  ├─ themes[] (含 severity, 算 high/mid/low + reqThemes count)
  ├─ completeness_gaps[]   (新输出字段)
  ├─ adjustment (-5..5)    (新输出字段)
  └─ adjustment_reason     (新输出字段)
                                     ▼
D1 numeric rule                  computeScore(input)  ──── lib/domain/scoring.ts (新增)
  └─ 数值一致性 issues
                                     ▼
DetectionRun.update              { score, grade, score_breakdown }
                                     ▼
                                ReportView UI (重做 ScoreDial)
```

### 4.2 公式（确定性, 可重放）

```ts
const REQUIRED_FIELDS = ["项目背景", "干系人", "需求清单"];

// 输入
type ScoreInput = {
  high: number;            // D0 themes flatMap items.filter(severity=high).length
  mid: number;
  low: number;
  N: number;               // D0 themes 中 "需求 N: ..." 的数量, 至少 0
  missingFields: number;   // completeness_gaps.filter(f => REQUIRED_FIELDS.includes(f)).length
  llmAdjust: number;       // D0 adjustment 字段, 缺失/非整数 → 0
};

function computeScore(i: ScoreInput): ScoreBreakdown {
  // Step 1: 加权缺陷密度
  const penalty = i.high * 10 + i.mid * 3 + i.low * 1;
  const N       = Math.max(i.N, 1);
  const WDD     = penalty / N;

  // Step 2: 分段线性映射
  function mapWDD(w: number): number {
    if (w <= 2) return 100 - w * 3;            // 0→100, 2→94
    if (w <= 8) return 94 - (w - 2) * 4;       // 8→70
    return Math.max(0, 70 - (w - 8) * 5);      // 15→35, 22→0
  }
  const qualityRaw = mapWDD(WDD);

  // Step 3: 高严重度地板(防 high 被密度稀释)
  const qualityFloor = Math.max(0, 100 - i.high * 6);
  const quality      = Math.min(qualityRaw, qualityFloor);

  // Step 4: 累扣完整度
  const completenessPenalty = i.missingFields * 6;     // 0~18

  // Step 5: LLM 微调 ±5
  const adjust = clamp(i.llmAdjust, -5, 5);

  // Step 6: 最终分
  const finalScore = clamp(0, 100, quality - completenessPenalty + adjust);

  // Step 7: 等级
  const grade = finalScore >= 90 ? "A"
              : finalScore >= 75 ? "B"
              : finalScore >= 60 ? "C" : "D";

  return {
    finalScore: Math.round(finalScore),
    grade,
    breakdown: {
      WDD: round1(WDD),
      penalty,
      N,
      qualityRaw,
      qualityFloor,
      quality,
      completenessPenalty,
      adjust,
      densityDisabled: i.N === 0,
    },
  };
}
```

### 4.3 公式直觉解释（用户能听懂的版本）

| 阶段 | 含义 |
|---|---|
| WDD | 每需求平均的"加权问题分"。"加权"指 high 算 10 分、mid 算 3 分、low 算 1 分。 |
| WDD ≤ 2 | 每需求基本干净 → 94-100 分（A） |
| WDD 2-8 | 每需求有点小问题 → 70-94 分（B 到 C） |
| WDD > 8 | 每需求都有硬伤 → 跌到 0（D） |
| 高严重度地板 | "通篇硬伤"不能被分母稀释。5 个 high 就封顶 70 分，10 个就封顶 40 分。 |
| 完整度 | 3 个公共字段（项目背景/干系人/需求清单），缺一个直接扣 6 分（不进 WDD，因为公共字段跟需求数无关）。 |
| LLM 微调 ±5 | LLM 看完文档可以加减 5 分，附一句话理由。但跨等级（A↔B）由公式决定。 |

### 4.4 边界 fallback

| 边界 | 处理 |
|---|---|
| `N === 0` (D0 没识别需求结构) | `WDD = penalty`（不除分母），`score_breakdown.densityDisabled = true`，前端 banner "未识别需求分组,按总量评分" |
| `holisticReport === null` (D0 整个失败) | 走 D1 totalIssues fallback：所有 issues 视为 mid，N=1，missingFields=0，adjust=0。前端隐藏 grade（仅显示分数 + "缺综述"标签）|
| `adjustment` 字段缺失或非整数 | 视为 0 |
| `adjustment` 超出 ±5 | clamp 到 ±5，warn 日志 |
| `completeness_gaps` 含未知字段名 | 只认 REQUIRED_FIELDS 里的，其余忽略 |

---

## 5. D0 LLM 输出新结构

### 5.1 字段增量（最小集 A）

```jsonc
{
  "themes": [...],                          // 现有
  "closing": "...",                          // 现有, 但格式简化(不再要求 "评级 X 级", 因为前端不再 parse)
  "completeness_gaps": ["报价", "交付物"],   // 新增
  "adjustment": -3,                          // 新增, integer -5..5
  "adjustment_reason": "全文偏空, 大量描述只有标题没有内容"  // 新增, < 30 字
}
```

### 5.2 prompt 改动

D0_SYSTEM_PROMPT 末尾追加：

```
此外, 必须额外输出三个 JSON 字段:

- completeness_gaps: 数组, 列出文档**完全缺失**的字段名
  必须从 ["项目背景", "干系人", "需求清单"] 中选, 凑不上的不要硬塞别的字段名
  - 项目背景: 客户为什么要这个项目 / 业务问题描述
  - 干系人: 客户方对接人 + 我方对接人 (PM/销售/技术)
  - 需求清单: 至少有 1 条 "需求 N: ..." 主题

- adjustment: 整数, 范围 -5 到 +5
  对公式给出的基础分做小幅调整。-5 表示"虽然 issue 不多但通篇空洞,我直觉应该扣更多",
  +5 表示"虽然 issue 看起来多但主线设计扎实,值得加分"。0 表示完全同意公式

- adjustment_reason: 一句话(< 30 字), 说明 adjustment 的理由
  例: "全文偏空, 章节只有标题没有内容" 或 "issue 集中在边界条件追问, 主线无硬伤"
```

### 5.3 closing 字段语义变化

旧：closing 必须按格式 `评级 X 级 / 主要失分项: A、B、C / 建议依次解决: ...`
新：closing 改成自由叙述（仍要锐利不留余地的风格），不再要求"评级 X 级"格式。**前端不再 parse closing 抽 grade**。

`scoreToGrade(score)` 函数保留，但只用于公式输出，不用于 LLM 输出 parse。

---

## 6. UI 改造（ReportView ScoreDial）

### 6.1 视觉布局

```
┌──────────────────────────────────────────┐
│  OVERALL · 综合评分                        │
│   ◯─────╮                                  │
│  │  70  │  C 级                            │
│  │  /100│                                  │
│   ╰─────╯                                  │
│                                            │
│  ━━━━━━━━ ━━━━━━━━ ━━━━━━━━              │ ← BreakdownBar 保留 (5 高 / 8 中 / 5 低)
│                                            │
│  质量 70 − 完整度 0 + LLM 0                │ ← mono 字体, ink-3
│  每需求加权缺陷 7.9                        │ ← 灰字, 解释锚
└──────────────────────────────────────────┘
```

### 6.2 圆环

- 数字 = `finalScore`（替换原来的 totalIssues）
- 副标题 "/ 100" + grade
- fill % = `finalScore / 100`（替换原 penalty 公式）
- 颜色：
  - A (≥90) sage 绿
  - B (75-89) sage 渐变 terra
  - C (60-74) terra
  - D (<60) terra-strong

### 6.3 扣分溯源行

mono 字体，font-size 11.5，color ink-3：

```
质量 {quality} − 完整度 {completenessPenalty} + LLM {adjust > 0 ? '+' : ''}{adjust}
```

如果 `breakdown.densityDisabled === true`，再追加一行 "未识别需求分组"。

### 6.4 LLM 调整理由 tooltip

把 `adjustment_reason` 显示成 hover tooltip 在 "LLM ±N" 那个数字上，提供"为什么 LLM 这么调"的可见性。

### 6.5 D0 失败时的退化

- `holisticReport === null`：圆环显示分数但隐藏 grade，圆环下方加 banner "综述模型未生成报告，仅显示数值检测结果"
- 不显示扣分溯源行（数据不全）

---

## 7. 数据库 schema 变更

```prisma
model DetectionRun {
  // 现有字段...
  score             Int?    // 0-100, null 表示尚未算分
  grade             String? // "A"|"B"|"C"|"D", null 表示 D0 失败
  score_breakdown   Json?   // ScoreBreakdown 类型
  // ...
}
```

migration 名: `20260505_scoring_redesign`

---

## 8. 文件改动清单

| 文件 | 改动性质 | 说明 |
|---|---|---|
| `lib/domain/scoring.ts` | **新增** | 纯函数 `computeScore(input): ScoreBreakdown`；export 公式 + 等级映射 + types |
| `lib/domain/scoring.test.ts` | **新增** | 8 真实场景 + 边界覆盖 |
| `lib/domain/detectors/d0_holisticReview.ts` | 修改 | prompt 加 3 字段输出；schema 加 3 字段；保留向后兼容（旧返回不报错） |
| `lib/domain/detectors/d0_holisticReview.test.ts` | 修改 | 测新字段 parse |
| `lib/platform/detectionWorker.ts` | 修改 | Step 8 之前调 `computeScore`，写入 DetectionRun 三个新列 |
| `prisma/schema.prisma` | 修改 | DetectionRun 加 3 列 |
| `prisma/migrations/20260505_scoring_redesign/migration.sql` | **新增** | ALTER TABLE |
| `app/detect/[id]/page.tsx` | 修改 | select 加 score/grade/score_breakdown |
| `app/detect/[id]/ReportView.tsx` | 修改 | ScoreDial 重做（§6）；从 `report.meta` 改读 `run.*` |
| `app/Dropzone.tsx` | 修改 | "正在执行 8 个检测项" 改成 "正在跑 全文复核 + 数值校对" |

---

## 9. 真实场景验证表

写入 spec + scoring.test.ts。

| # | 文档画像 | h/m/l | N | gap | WDD | quality | -完整度 | LLM | finalScore | grade |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 完美单需求 | 0/0/0 | 1 | 0 | 0 | 100 | 0 | 0 | 100 | A |
| 2 | 良好 5 需求纯 mid | 0/8/0 | 5 | 0 | 4.8 | 83 | 0 | 0 | 83 | B |
| 3 | 截图那份 | 5/8/5 | 10 | 0 | 7.9 | 70 | 0 | 0 | 70 | C |
| 4 | 同 #3 + 缺 2 字段 | 5/8/5 | 10 | 2 | 7.9 | 70 | -12 | 0 | 58 | D |
| 5 | 灾难 10 需求 10 high | 10/0/0 | 10 | 1 | 10 | 40 | -6 | -3 | 31 | D |
| 6 | N=0 兜底 | 3/2/1 | 0 | 0 | 37 | 0 | 0 | 0 | 0 | D |
| 7 | 极端 100 个 low | 0/0/100 | 1 | 0 | 100 | 0 | 0 | 0 | 0 | D |
| 8 | LLM 拉满 | 2/0/0 | 5 | 0 | 4 | 86 | 0 | +5 | 91 | A |

---

## 10. 测试策略

### 10.1 单元测试 (`lib/domain/scoring.test.ts`)

- 8 个真实场景（§9 表）每行一个 `it()`
- 边界覆盖：
  - `clamp(adjust, -5, 5)` —— input 100 / -100 / NaN / undefined → 期望 5 / -5 / 0 / 0
  - `N=0` → densityDisabled=true，WDD = penalty
  - `qualityFloor` 触发：high=20 → floor=0，覆盖 qualityRaw
  - `mapWDD(0) === 100`, `mapWDD(2) === 94`, `mapWDD(8) === 70`, `mapWDD(22) === 0`

### 10.2 D0 prompt 测试 (`d0_holisticReview.test.ts`)

- mock LLM 返回带新字段的 JSON → schema 验证通过
- mock LLM 返回**没有**新字段的旧格式 JSON → 视为 missingFields=0 / adjust=0，不抛错
- mock LLM 返回 `adjustment: 99` → clamp 到 5，warn 日志
- mock LLM 返回 `completeness_gaps: ["报价", "项目背景"]`（含已废弃字段）→ 只认 "项目背景"

### 10.3 集成测试

- 手工跑一份历史 docx 的回归：旧 grade vs 新 grade，人 review 一次确认 baseline
- detectionWorker 测试加一个 fixture：mock D0 返回完整新格式 JSON → 期望 DB 写入 score/grade/score_breakdown

---

## 11. 实施顺序（writing-plans 阶段细化）

粗略阶段：

1. **P0** scoring.ts 纯函数 + 单测（§9 表全过）
2. **P0** schema migration + DetectionRun 三个新列
3. **P0** detectionWorker 调 computeScore 写新列（先用空字段：missingFields=0, adjust=0）
4. **P0** ReportView ScoreDial 改造读新字段
5. **P1** D0 prompt 改造输出 3 字段 + schema 加字段
6. **P1** detectionWorker 用 D0 新字段算分
7. **P2** Dropzone stale 文案修复
8. **P2** D0 失败的 UI 退化 banner

P0 独立可上线（grade 暂时来自空 LLM 字段，等同公式直出）；P1 让 LLM 实际参与。

---

## 12. 风险与已知妥协

- **历史 run 没有 score/grade**：DetectionRun 新列 nullable，老 run 报告页 fallback 走旧逻辑（保留代码路径）。新 run 全部走新评分。
- **LLM JSON parse 失败率上升**：新增 3 字段会让 prompt 复杂度上升，JSON 失败率可能从 5% 升到 8%。监控 LLMCallTrace.parse_error 列。
- **LLM 给出的 adjustment 系统性偏负**：LLM prompt 风格"锐利不留余地"会让 adjustment 倾向负方向，平均 -2 左右。如果跑批后发现 adjustment 中位数 < -3，调 prompt 让 LLM 默认给 0。
- **completeness_gaps 字段对得不准**：LLM 可能漏判"项目背景缺失"。bias 监控：跑一批已知缺背景的文档，看 gaps 命中率。
- **A3 memory 那条复评 52/B vs 58/B**：本设计**不能完全消除**复评抖动，因为 LLM 仍参与（adjust ±5）。但抖动会被限制在 5 分以内，且只在等级边界（74↔76）才可能跨档。

---

## 附录 A · ScoreBreakdown 类型

```ts
export interface ScoreBreakdown {
  finalScore: number;       // 0-100, 已四舍五入
  grade: "A" | "B" | "C" | "D";
  breakdown: {
    WDD: number;            // 加权缺陷密度, 1 位小数
    penalty: number;        // high*10 + mid*3 + low*1
    N: number;              // 实际用的需求数 (max(i.N, 1))
    qualityRaw: number;     // mapWDD 输出, 未应用地板
    qualityFloor: number;   // 高严重度地板
    quality: number;        // min(qualityRaw, qualityFloor)
    completenessPenalty: number;  // missingFields × 6
    adjust: number;         // clamped LLM adjustment
    densityDisabled: boolean;     // N=0 fallback flag
  };
}
```

## 附录 B · D0 输出 schema 变化

```ts
export interface HolisticReviewReport {
  themes: ReviewTheme[];
  closing?: string;                                // 现有, 自由叙述
  completeness_gaps?: string[];                    // 新增
  adjustment?: number;                             // 新增, -5..5
  adjustment_reason?: string;                      // 新增, < 30 字
  // 以下保留但 deprecated, 留作向后兼容
  score?: number;
  grade?: "A" | "B" | "C" | "D";
  model?: string;
}
```
