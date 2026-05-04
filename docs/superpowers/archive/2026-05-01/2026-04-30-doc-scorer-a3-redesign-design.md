# doc-scorer A3 重设计：单调用 + 人机合议 + 可选复评

| | |
|---|---|
| **日期** | 2026-04-30 |
| **状态** | spec review v3 APPROVED — 等用户终审 |
| **作者** | brainstorming session |
| **范围** | 整个 doc-scorer 项目（前端 + API + skill prompt） |

---

## 1. 背景与现状

### 1.1 项目目标（来自 PRODUCT.md）

让 AI 充当售前需求确认单的"严师"：在文档进入研发流程前，找出所有表述/逻辑问题，给出可直接套用的改写，并通过人机合议确保最终版本是售前自己拍板的。

### 1.2 当前架构（3-call）

```
上传 docx
  → /api/score      (5500 + 1300 token, 20s)
  → 用户在 OptimizePanel 选 issues
  → /api/optimize   (5000 + 3000 token, 15s)
  → 用户看 before/after, 可二次编辑
  → /api/rescore    (4800 + 1400 token, 20s)
  → 用户看分数对比
  → /api/export     (生成 docx)
```

单流程合计 **~22K token / 55 秒**。

### 1.3 已观察到的问题

| # | 问题 | 证据 |
|---|---|---|
| P1 | 同份文档 3 次评分得 78/76/82——非确定性输出 | logs 12-42/43/44；temperature=0.2 + 无 seed |
| P2 | AI 漏报严重（一份文档只报 2-3 条 issue） | logs 12-44；强制 13 项清单未充分发挥 |
| P3 | "200 个人 vs 200 条"等需求内部不一致漏报 | 用户报告；缺 F 类检查 |
| P4 | optimize 用更高级的模糊词替代原模糊词 | logs 15-06；rescore 同分确认 |
| P5 | 3 次调用每次都重发 4K SKILL.md → token 浪费 | 静态分析 |
| P6 | 死代码 `lib/scoreCore.ts` | 静态分析 |

### 1.4 已应用的修复

- temperature=0 + seed=42（解决 P1）
- SKILL.md 加 13 项强制清单 + Step 4 跨文档扫描（缓解 P2、P3）
- optimize prompt 加禁敷衍措辞规则（缓解 P4）

### 1.5 仍未解决

- **架构层面 token 浪费**——3 次调用各自完整重发 SKILL.md
- **AI 改写质量上限**——即使禁敷衍，AI 在大量 issue 下注意力分散
- **死代码 + 重复职能**——optimize 端点逻辑可以并入 score
- **合议感弱**——"一键优化"按钮暗示 AI 替你做完，实际产品定位是 C（人机合议）

---

## 2. 目标与非目标

### 2.1 目标

| 优先级 | 目标 | 量化指标 |
|---|---|---|
| 高 | 把单流程 token 降下来 | 不复评 ≤12K，复评 ≤18K（含 prompt caching 后再 -2K） |
| 高 | 让"人合议"成为强信号 | 未合议时 [复评][下载] 按钮 disabled |
| 高 | 删除冗余架构 | 删 optimize 端点 / OptimizePanel / scoreCore |
| 中 | 防 AI 敷衍式改写复发 | 禁敷衍措辞规则进 SKILL.md |
| 中 | 文档支持迭代 | 复评保留为可选按钮，售前可看分数变化 |

### 2.2 非目标

- **不还原原 docx 格式**——导出仍是干净模板（Tier 2.5 取舍延续）
- **不做云端存储**——logs 仍在本地文件系统
- **不引入 SSE 流式输出**——保持普通 HTTP JSON 响应
- **不改基础信息抽取的字段集**——project_name / delivery_date / client_contact 不变
- **不做账号 / 多用户隔离**——仍是单机工具

---

## 3. 设计

### 3.1 架构总览

```
┌─────────────────┐     ┌─────────────────────┐
│   上传 docx     │────▶│  /api/score (1次)   │
└─────────────────┘     │  返回:              │
                        │   extraction       │
                        │   scoring (issues)  │
                        │   proposals ★ 新增  │
                        └──────────┬──────────┘
                                   │
                                   ▼
                        ┌─────────────────────┐
                        │  合议工作台 (主页)  │
                        │  - 每条 proposal    │
                        │    四选一: pending  │
                        │    /accepted/edited │
                        │    /rejected        │
                        └─────────┬─────┬─────┘
                                  │     │
              全部合议完毕 → 解锁 │     │
                                  ▼     ▼
                ┌───────────────────┐  ┌───────────────────┐
                │ /api/rescore (可选)│  │ /api/export        │
                │ 算合议后的分数     │  │ 生成新 docx 下载   │
                └───────────────────┘  └───────────────────┘
```

**端点变化**：

| 当前 | 新设计 |
|---|---|
| `/api/score` | 同名，输出 schema 加 `proposals[]` 字段 |
| `/api/optimize` | **删除** |
| `/api/rescore` | 保留，从必经降为按钮 |
| `/api/export` | 不变 |
| `/api/logs/*` | 不变 |

### 3.2 Token 账本

|  | 现状 | A3 | 命中 cache 后 |
|---|---:|---:|---:|
| score 输入 | 5500 | 5500 | ~3500 |
| score 输出 | 1300 | **3500** ↑ | 3500 |
| optimize 输入 | 5000 | ✗ | ✗ |
| optimize 输出 | 3000 | ✗ | ✗ |
| rescore 输入 | 4800 | 4800 (按需) | ~3000 |
| rescore 输出 | 1400 | 1400 | 1400 |
| **不复评** | 14800 | 9000 | **7000** |
| **复评一次** | 21000 | 15200 | **11400** |

### 3.3 数据形状

#### 3.3.1 新增类型 + 契约

```ts
interface RequirementProposal {
  seq: number;                      // ★ 必须等于该 proposal 改写的原 requirement.seq
  proposed: { name: string; description: string; reason: string };
  related_issue_ids: number[];      // 这版改写解决了哪些 issues
  notes: string;                    // AI 的假设、特殊说明（dev_question 类必填）
}

type ReviewStatus = "pending" | "accepted" | "edited" | "rejected";

interface ProposalReview {
  seq: number;
  status: ReviewStatus;
  finalContent?: { name: string; description: string; reason: string }; // edited 时必填
  // 编辑模式回滚用：进入编辑前的状态快照
  preEditSnapshot?: { status: ReviewStatus; finalContent?: ProposalReview["finalContent"] };
}

interface FullResult {
  extraction: Extraction;
  scoring: Scoring;
  proposals: RequirementProposal[];
}
```

**硬性契约（运行时校验）：**

1. **proposals[].seq 必须 ⊆ origReqs.seq 集合**——AI 不得编新 seq，前端解析后做 zod 校验，违反则降级（剔除非法 proposal + 控制台警告）
2. **issues 中 seq>0 的 set 必须 ⊆ proposals[].seq**——若 issue 关联了某需求但 proposal 漏写，记一条 console.warn，但不阻断
3. **proposals[] 是 sparse 的**：只覆盖至少有一条 issue 的需求；无 issue 的需求不出现在 proposals 中

#### 3.3.2 删除类型

- `OptimizeResult`
- `RequirementRewrite`

#### 3.3.3 `Issue.rewrite` 字段的处置（明确决策）

**保留**`Issue.rewrite`，但**职能下沉为"逐条 issue 的局部 fix 提示"**：

- 仍由 AI 输出（用于驱动 AI 自己想清楚每条 issue 的 fix 是什么再合并到 proposal）
- **前端 UI 不直接展示** issue.rewrite——展示的是 `proposal.proposed`
- 运行时校验：`issues[i].rewrite` 内容应被 `proposals[i].proposed.description` 覆盖（语义上）
- 这相当于让 AI 走"先想局部 → 再做全局合并"的思考链，对抗注意力分散（缓解 R2）

#### 3.3.4 状态机解析函数

```ts
function resolveFinal(
  origReqs: Requirement[],
  proposals: RequirementProposal[],
  reviews: Map<number, ProposalReview>   // ← Map 而非数组
): { requirements: Requirement[]; warnings: string[] } {
  const warnings: string[] = [];
  const requirements = origReqs.map((r) => {
    const review = reviews.get(r.seq);
    if (!review || review.status === "pending" || review.status === "rejected") return r;
    if (review.status === "edited") {
      if (!review.finalContent) {
        warnings.push(`req#${r.seq} status=edited 但 finalContent 缺失，回退原文`);
        return r;
      }
      return { ...r, ...review.finalContent };
    }
    if (review.status === "accepted") {
      const p = proposals.find((p) => p.seq === r.seq);
      if (!p) {
        warnings.push(`req#${r.seq} status=accepted 但找不到对应 proposal（invariant violated）`);
        return r;
      }
      return { ...r, ...p.proposed };
    }
    return r;
  });
  return { requirements, warnings };
}
```

调用方收到 warnings 应在控制台 warn + UI 弹一个隐藏统计（开发期诊断用）。

### 3.4 SKILL.md 变更

#### 3.4.1 新增 Step 4.5「为有问题的需求写 proposal」

放在 Step 4（跨文档扫描）和 Step 5（评分）之间。规则：

- 对**每条至少有一个 issue 的需求**，输出一份 `RequirementProposal`
- proposed.description 必须融合该需求所有相关 issue 的 rewrite，不丢失任何具体细节
- 禁敷衍措辞清单（与 SKILL.md 模糊词清单合并）：一些 / 适当 / 尽快 / 相关 / 若干 / 合理 / 一定数量 / 根据情况 / 不同情况 / 视情况 / 等等 / 及其他 / 优化 / 完善 / 加强 / 改善 / 适度 / 灵活 / 必要时 / 大致 / 部分 / 通常 / 一般 / 默认情况下 / **特定** / **遵循特定流程** / **符合相关规范** / **请提供 XX**
- 严禁"把球踢回去"句式
- dev_question 类的 issue：必须给出具体默认值（不是"特定值"），并在 notes 里注明"假设：xxx，需售前确认"

#### 3.4.2 输出 schema 加 proposals

```json
{
  "extraction": { ... },
  "scoring": { ... },
  "proposals": [
    {
      "seq": 4,
      "proposed": {
        "name": "...",
        "description": "...",
        "reason": "..."
      },
      "related_issue_ids": [1, 2, 3],
      "notes": "..."
    }
  ]
}
```

#### 3.4.3 SKILL.md 瘦身

| 章节 | 当前 | 目标 | 动作 |
|---|---:|---:|---|
| 介绍 | 400 | 300 | 合并冗长嘱咐 |
| Step 2 抽取 | 400 | 300 | 合并涉及端表 |
| Step 4 跨扫描 | 400 | 350 | 精简 |
| **新 Step 4.5** | 0 | +500 | 新增 |
| Step 5 评分 | 800 | 600 | 合并表头 |
| 输出 schema | 300 | 400 | 加 proposals |
| 字段填写规范 | 300 | 250 | 精简 |
| 自检 | 200 | 150 | 精简 |
| **总计** | ~4085 | ~3550 | -13% |

### 3.5 UI 设计

#### 3.5.1 主页面布局（合议工作台）

详见 §3 中的 ASCII sketch。要点：

- 取消「修改建议」/「需求抽取」双 Tab
- issues 嵌进所属 requirement 卡片
- 顶栏 [复评] [下载] 在未合议完前 disabled
- 每条 requirement 一张卡：左原文 / 右 AI 建议 / 状态点 / 三按钮

#### 3.5.2 合议状态可视化

| Status | 视觉 | 触发 |
|---|---|---|
| `pending` | 陶土橘点 + 「待合议」 | 默认 |
| `accepted` | 绿点 + 「已采纳」 | 点「采纳 AI 版」 |
| `edited` | 蓝点 + 「已修改」 | 进编辑模式保存 |
| `rejected` | 灰点 + 「已拒绝」 | 点「拒绝保留原文」 |

#### 3.5.3 编辑模式（status="edited"）

点「改后采纳」→ AI 建议变为 textarea 三件套：

- name 输入框
- description textarea（多行）
- reason textarea（多行）

保存后状态切到 `edited`，最终交付用 `finalContent`。

#### 3.5.4 进度与解锁

**解锁判定（明确逻辑）**：

```ts
// 所有 proposal 都被显式合议过（不再是 pending）才解锁
const allReviewed = proposals.length === 0
  || proposals.every(p => {
    const r = reviews.get(p.seq);
    return r && r.status !== "pending";
  });

const canRescore = allReviewed;
const canDownload = allReviewed;
```

- 页面初始化时把每条 proposal 都写入 `reviews` 表，status=`pending`（避免"reviews 是空 Map → some() 返回 false → 按钮反常亮起"的 bug）
- 进度条文案：「已合议 N/M · 待合议 K 条」
- **零 proposal 文档**（完美无 issue）：进度条改为「本文档无需合议，可直接下载」+ 按钮立即解锁
- 离开页面前如有 pending：confirm 提示

#### 3.5.5 状态转移规约

```
       ┌──────────┐
       │ pending  │
       └────┬─────┘
            │ (默认所有 proposal 起步态)
   ┌────────┼─────────────┐
   ▼        ▼             ▼
[采纳]   [改后采纳]    [拒绝]
   │        │             │
   ▼        ▼             ▼
accepted  edited       rejected
   │        │             │
   └────┬───┴──────┬──────┘
        │          │
        ▼          ▼
     可双向自由切换
     (任意非 pending → 任意非 pending 直接覆盖)
     特殊：edited → accepted 弹 confirm "你的修改将被丢弃"
     特殊：从任意 → pending 需要点"重置"按钮
```

**编辑模式取消行为**：

- 进入编辑模式（点"改后采纳"）时，把当前的 `(status, finalContent)` 存入 `preEditSnapshot`
- 用户保存 → status=`edited`, finalContent=当前输入, preEditSnapshot 清空
- 用户取消 → 恢复 preEditSnapshot 里的 (status, finalContent)，preEditSnapshot 清空

**状态切换时 finalContent 处置（避免残留陈旧编辑数据）**：

- 切到 `accepted` / `rejected` / `pending`：**必须清空 `finalContent = undefined`**（若曾有过编辑也丢弃，避免下次进编辑模式 preEditSnapshot 抓到陈旧值）
- 切到 `edited`：必须有 finalContent（来自编辑表单保存）
- 不变量：`finalContent !== undefined ⟺ status === "edited"`

#### 3.5.6 持久化策略

- **存储位置**：`sessionStorage`，不是 localStorage（不跨标签页持久化，防数据混淆）
- **key 设计**：`doc-scorer:reviews:<runId>`，runId 是本次 score 调用的标识
- **写入时机**：每次 reviews Map 变更后 debounce 300ms 写一次
- **清除时机**：(a) 上传新文档（开始新 runId）；(b) 用户点"评分新文档"按钮；(c) 下载成功后弹"是否清空合议"
- **恢复时机**：页面挂载时按当前 runId 读，命中则把 reviews state 初始化成存档值

**多标签页行为（明确预期，不是 bug）**：

- sessionStorage 按 tab 隔离——用户复制 URL 到新标签页打开同一个 runId 时：
  - 新 tab 看到的 reviews 来自该 tab 自己的 sessionStorage（首次打开为空，触发 §3.5.4 初始化预填）
  - 两个 tab 的合议状态**互不可见**，各自独立操作
  - "哪个 tab 先点下载" → 用各自 reviews 算 effectiveRequirements，互不影响
- 这是预期行为，**不引入 BroadcastChannel**——双标签页对同一文档做合议在售前场景几乎不会发生，引入 cross-tab 同步会显著复杂化状态管理
- 风险接受：售前若同时开两个标签操作，最后下载的那个赢，前一个的 reviews 会"消失"（仍在那个 tab 的 sessionStorage 里，但不影响后端）

#### 3.5.7 "一键全部采纳"按钮（可选 / 隐藏）

**默认不暴露**。仅在用户合议过 ≥1 条 proposal 后，在进度条旁出现一个不显眼的小链接「一键采纳剩余 N 条」。

**意图**：避免用户看都没看就 yolo；同时给"看了几条觉得 AI 都还行"的省时通道。

#### 3.5.8 删除

- 整个 `OptimizePanel.tsx`
- 顶栏「✦ 一键优化」按钮
- 抽取 Tab / 修改建议 Tab 切换
- "复制建议"按钮**保留**（用户可能想把改写发群里讨论）→ 移到 ProposalCard 右上角，名字改为"复制 AI 版"

### 3.6 Prompt Caching（正交优化，需先 PoC 验证）

#### 3.6.1 假设与不确定性

**断言**：Moonshot Kimi 兼容 OpenAI / Anthropic 风格的 prompt caching。
**实际状态**：未验证。Moonshot 的 context caching 协议可能与 OpenAI/Anthropic 都不同。

#### 3.6.2 实施前 PoC（强制前置）

写一个最小测试脚本：用同一份 system prompt（取当前 SKILL.md）连续发两次相同请求，对比 `usage` 字段：

- **若返回字段含 `cached_tokens` / `prompt_cache_hit_tokens` 且 > 0** → caching 有效，按 §3.6.3 实施
- **若不含 / 字段为 0 / 调用 400 报错** → Moonshot 不支持，**降级方案**：score / rescore 调用照常发出，但 messages 中**不挂 cache_control 字段**（其他逻辑不变）；§3.2 token 表"命中 cache 后"那一栏的收益取消；最终单流程 token = 9000(不复评)/ 15200(复评)，仍比现状 22000 省

PoC 输出落到 `docs/superpowers/poc-results/2026-04-30-moonshot-cache.md`，作为实施 R5 的前置依据。

#### 3.6.3 实施细节（PoC 通过后）

```ts
// 仅在 system message 上挂 cache_control，user message 不挂
messages: [
  { role: "system", content: systemPrompt, cache_control: { type: "ephemeral" } },
  { role: "user", content: userMessage },  // 每次都不一样，不缓存
]
```

**Cache prefix 边界要求**：

- score 和 rescore 共用**同一份 SKILL.md** system prompt（字节级一致）
- system message 后面紧跟的 user message **可以不同**——cache 范围 = 仅 system message
- `score` 与 `rescore` 端点共享 cache（首次 score 调用建立缓存，后续 rescore 命中）

效果：SKILL.md 那 ~4K token 第二次起计费 -50% 左右（假设 Moonshot 计费规则与 OpenAI 类似）。

### 3.7 改动文件清单 + 推进顺序

#### 3.7.1 文件清单

| # | 文件 | 动作 |
|---|---|---|
| 1 | `.skills/presales-full-review/SKILL.md` | 加 Step 4.5 + 瘦身 + schema 加 proposals |
| 2 | `lib/types.ts` | 加 RequirementProposal/ProposalReview/ReviewStatus；删 OptimizeResult/RequirementRewrite |
| 3 | `app/api/score/route.ts` | **轻改**：runtime 校验新 schema（zod 或手写）；调用方仍兼容 |
| 4 | `lib/scoreCore.ts` | **删除** |
| 5 | `lib/optimizePrompt.ts` | **删除** |
| 6 | `app/api/optimize/route.ts` | **删除整个目录** |
| 7 | `components/OptimizePanel.tsx` | **删除** |
| 8 | `app/page.tsx` | 大重写，整合合议工作台 |
| 9 | `components/ProposalCard.tsx` | 新建（详见 §3.5） |
| 10 | `components/ReviewProgress.tsx` | 新建（顶部进度条） |
| 11 | `lib/resolveFinal.ts` | 新建（§3.3.4 那个纯函数 + 单测） |
| 12 | `app/api/rescore/route.ts` | 加 cache_control（PoC 通过时）；调用方变化 |
| 13 | `app/api/export/route.ts` | 不变 |
| 14 | `lib/aiClient.ts` 或 score/rescore 内联 OpenAI 实例化处 | 加 prompt caching `cache_control` |
| 15 | `scripts/poc-moonshot-cache.mjs` | PoC 脚本，验证 caching（一次性） |

#### 3.7.2 推进顺序（避免中间编译失败）

**前置**：先跑 §3.6.2 的 Moonshot caching PoC，输出落 docs/poc-results/。

**正式动手按以下顺序，每一步都保持项目 npm run dev 能编译**：

| 步 | 动作 | 含义 |
|---|---|---|
| A | 在 page.tsx 把 OptimizePanel import + 调用先注释掉 | 失去优化功能但保住编译 |
| B | 删 components/OptimizePanel.tsx | 没人引用了 |
| C | 删 app/api/optimize/ + lib/optimizePrompt.ts + lib/scoreCore.ts | 同上 |
| D | 改 lib/types.ts 加新类型、删旧类型 | 此时 page.tsx 可能少量类型错误，先忽略或临时 any |
| E | 写 lib/resolveFinal.ts + 单测 | 独立可测 |
| F | 改 SKILL.md（加 Step 4.5 + 瘦身 + schema 加 proposals） | 静态文件改完 |
| G | 改 app/api/score/route.ts 的 runtime 校验，加 cache_control | 后端 ready |
| H | 改 lib/aiClient（如果有的话）或 rescore route 也加 cache_control | 后端 ready |
| I | 写 components/ProposalCard.tsx + ReviewProgress.tsx | 组件 ready |
| J | 重写 app/page.tsx，把 ProposalCard / ReviewProgress 接上，state 用 reviews Map；**完成后 grep `: any` 清掉 D 步留下的临时类型** | UI ready |
| K | 加 sessionStorage 持久化（§3.5.6） | polish |
| L | 联调：上传一份测试 docx 跑全流程，对照验收清单 | done |

理想情况下整个改动落到一个分支，**不分 PR 增量合并**，因为中间状态既不是旧设计也不是新设计。

---

## 4. 风险与缓解

| # | 风险 | 缓解 |
|---|---|---|
| R1 | score 单次输出从 1.3K 涨到 3.5K，逼近 8K 上限 | 每条 rewrite ≤ 200 字；JSON 救援逻辑兜底；finish_reason=length 时前端弹"建议拆分文档为 ≤8 需求/份后重传"提示，不做自动重试 |
| R2 | AI 在一次调用做 5 件事注意力分散，可能让 P2（漏报）回潮 | SKILL.md 显式 Step 顺序 + 自检 7 条 + 保留 `Issue.rewrite` 让 AI 走"先想局部 → 再合并"思考链。**实施前小样本 A/B**：拿过去漏报最严重的 3 份文档跑新 1-call vs 旧 3-call，issue 数量 / 类型对比；若新版漏报率上升 ≥20%，回退到 score+rescore 两段式（rescore 仅打分，不写 proposal） |
| R3 | 合议后的最终版本和 AI 评分时看到的不一致 | UI 标注「原分 = AI 看原稿；现分 = 复评合议结果」 |
| R4 | 删除 OptimizePanel + optimize 端点会破坏旧日志展示 | runLog 系统不变；旧 optimize 类日志变孤儿但 `/logs` 仍能查看 |
| **R5** | **Moonshot 不支持 OpenAI 风格 prompt caching** | §3.6.2 强制前置 PoC；不支持时降级为无 cache 方案（仍比现状省 30-60% token，依赖是否复评） |
| **R6** | **用户合议中途页面崩溃 / 网络断 / 误关标签** | §3.5.6 sessionStorage 持久化；恢复到上次保存点 |
| **R7** | **AI 输出 proposals 但漏写某条受影响需求 / 写错 seq** | §3.3.1 契约 + 运行时 zod 校验 + warning 日志，不阻断主流程 |

---

## 5. 验收标准

### 5.1 "典型场景"定义（量化 token 验收的锚点）

- 测试文档集：3 份不同复杂度（小：3-4 需求/平均 2 issue/需求；中：6-8 需求/3-4 issue；大：12-15 需求/4-5 issue）
- "典型场景" = 中等复杂度文档

### 5.2 验收清单

**功能正确性：**

- [ ] 上传中等复杂度 docx，单次 score 调用拿到 score + issues + proposals 三件套
- [ ] 至少 3 条 proposal description 含具体数字 / 字段名 / 规则值（无敷衍词）；用 grep 扫禁用词清单全覆盖 0 命中
- [ ] proposals[].seq 全部 ⊆ extraction.requirements[].seq；运行时校验通过
- [ ] 下载新 docx 是 Word 2007+ 真实文档（用 mammoth.js 或 unzip 看 word/document.xml 含合议后内容验证）
- [ ] 不存在引用 OptimizePanel / OptimizeResult / optimize 端点的代码（grep 验证）
- [ ] runLog 正常工作，新评分能看到 raw response 含 proposals 字段

**合议交互：**

- [ ] 页面初始化时 reviews 表已预填所有 proposal status=pending
- [ ] 任一 proposal pending 时 [复评][下载] 按钮 disabled，hover 提示"请先合议完所有改写建议"
- [ ] 全合议（accepted/edited/rejected 任意）后按钮亮起
- [ ] 编辑模式取消后回到进入前的状态（pending → pending 或 accepted → accepted）
- [ ] 零 proposal 文档：进度条文案变 "本文档无需合议，可直接下载"，按钮立即解锁
- [ ] 刷新页面后合议状态从 sessionStorage 恢复
- [ ] 上传新文档清除旧合议状态

**评分质量：**

- [ ] 同份 docx 评分两次（temp=0 + seed=42 + cache），分差 ≤ 1
- [ ] 在 3 份测试文档上，至少 2 份做完合议+复评后**分数不退步**（>= 原分）
- [ ] 在 3 份测试文档上，至少 2 份的 proposal 经**人工抽检**判定为"实质改进"（不是同义改写或更模糊的措辞，防 AI 钻"不改进但保住分数"空子）
- [ ] 单文档典型场景下 issue 漏报率 ≤ 旧 3-call 架构（基于 R2 的 A/B 对比）

**Token / 性能：**

- [ ] 中等复杂度文档完整闭环 token：不复评 ≤ 12K，复评 ≤ 18K（不含 cache）
- [ ] 命中 cache 后，第二次起 score 调用 usage.cached_tokens（或 Moonshot 等价字段）> 3000
- [ ] 单次 score 不命中 finish_reason=length（中等文档下）

**Cache 验证（仅 R5 PoC 通过时）：**

- [ ] 同份 SKILL.md 不变情况下连续两次 score 调用，第二次 usage 字段含 cached_tokens / prompt_cache_hit_tokens > 3000
- [ ] 若 PoC 失败，§3.2 cache 收益栏作废，但 §3.7 改动仍按非-cache 路径推进

**A/B 对照（实施前置）：**

- [ ] R2 小样本测试报告落到 `docs/poc-results/2026-04-30-1call-vs-3call.md`，3 份文档对比 issue 数量 / 漏报率，新版漏报率不超过旧版 +20%

---

## 6. 后续工作（不在本期）

- 若需要保留原 docx 格式（letterhead / 表格 / checkbox），二期做 Tier 3 解析回填
- 若团队要看长期质量趋势，加 dashboard
- 若多人使用，加账号 / 多文档管理

---

## 7. 实施备忘（writing-plans 阶段 pick up）

由 spec review v3 提出，不影响设计但需在 implementation plan 中显式列出：

1. **resolveFinal 单测覆盖（实施 E 步）**：至少 4 个 case
   - reviews 空 Map → 全返原文
   - status=accepted 但 proposal 缺失 → 记 warning + 回退原文
   - status=edited 但 finalContent 缺失 → 记 warning + 回退原文
   - 混合状态（accepted + edited + rejected + pending）→ 各自正确解析

2. **sessionStorage 写入 / 清除竞态（实施 K 步）**：
   - 上传新文档触发 reviews 清除时，**必须 cancel 在飞的 debounce timer**，避免旧值在新 runId 挂载后被异步写入覆盖
   - 或：写入时校验 `currentRunId === keyRunId`，不匹配则跳过

3. **ProposalCard 兜底分支（实施 I 步）**：
   - 当某 requirement 在 issues 里被引用、但 proposals[] 中找不到对应项时（违反 §3.3.1 契约 #2），ProposalCard 走"无可合议项"分支显示原 requirement 内容 + 一行小字"AI 未对此条给出改写建议"
   - 不阻断主流程，控制台 warn 由 resolveFinal 统一发出
