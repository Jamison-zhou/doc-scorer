# doc-scorer A3 重设计 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 doc-scorer 从 3-call 架构（score → optimize → rescore）重构为 1-call（score 含 proposals）+ 强制人机合议 + 可选复评 + Moonshot prompt caching；预期单流程 token 从 ~22K 降到 ~9K（不复评）/ ~15K（复评）。

**Architecture:** AI 在 score 调用一次性输出评分 + issues + 每条受影响需求的完整改写 proposal。前端用合议工作台（取代弹层 OptimizePanel），用户对每条 proposal 做 accept/edit/reject 三选一。所有 proposal 合议完成后解锁 [复评]、[下载新 docx] 两个按钮。

**Tech Stack:** Next.js 14 (App Router), React 18, TypeScript, Tailwind v3, OpenAI SDK 调 Moonshot Kimi v1-128k，docx 9.6.1 生成 Word 文件。新增 vitest 做纯函数单测。

**Spec:** `docs/superpowers/specs/2026-04-30-doc-scorer-a3-redesign-design.md`

**项目状态：** 不在 git 仓库中。

**Shell 假设：** plan 中的命令默认 bash（Git Bash / WSL）。Windows PowerShell 用户：`rm` → `Remove-Item -Recurse -Force`；多行 `\` 续行 → 单行或反引号续行；`grep` → `Select-String` 或 ripgrep。

---

## Task -1：建立 checkpoint 机制（强制前置）

由于项目不在 git 仓库，没有回退能力。卡壳时无法回退到上一个工作状态。必须先建本地 checkpoint。

- [ ] **Step -1.1: 初始化 git（若用户同意）或建文件快照**

询问用户：是否同意 `git init` 建本地 git 仓库（不推送任何远端，仅作 checkpoint 用）？

若同意：
```bash
cd D:/project/doc-scorer
git init
git add -A
git commit -m "baseline before A3 redesign"
```
后续每个 Task 末尾加 `git add -A && git commit -m "Task N done"` 步骤。

若拒绝：
```bash
cd D:/project
cp -r doc-scorer doc-scorer.bak-2026-05-01
```
卡壳时手动从 .bak 目录回滚改动文件。

- [ ] **Step -1.2: 验证 baseline**

```bash
cd D:/project/doc-scorer
npm run dev
```
Expected: ✓ Compiled / / Ready in N s — 当前代码可跑通。

**完成判定：** 有 git baseline commit 或 .bak 目录；dev server 可跑通。

---

## File Structure

### 删除
- `components/OptimizePanel.tsx` (32 KB)
- `app/api/optimize/route.ts` (整目录)
- `lib/optimizePrompt.ts`
- `lib/scoreCore.ts` (死代码)

### 修改
- `.skills/presales-full-review/SKILL.md` — 加 Step 4.5 + schema 加 proposals + 瘦身
- `lib/types.ts` — 加 RequirementProposal/ProposalReview/ReviewStatus + meta 字段；删 OptimizeResult/RequirementRewrite
- `app/api/score/route.ts` — runtime sanitize 校验 + cache_control + meta.truncated 透传
- `app/api/rescore/route.ts` — cache_control
- `app/page.tsx` — 大重写：合议工作台

### 新建
- `lib/resolveFinal.ts` — 状态机 → 最终 requirements 的纯函数
- `lib/resolveFinal.test.ts` — vitest 单测
- `components/ProposalCard.tsx` — 单条需求合议卡片
- `components/ReviewProgress.tsx` — 顶部进度条
- `lib/sessionStore.ts` — sessionStorage 持久化封装（含 debounce + race-safe write）
- `scripts/poc-moonshot-cache.mjs` — PoC 验证 Moonshot 是否兼容 cache_control
- `vitest.config.ts` — 测试配置

### 文件职能边界

| 文件 | 单一职责 |
|---|---|
| `lib/types.ts` | 所有共享类型 |
| `lib/sanitize.ts` | runtime 契约校验纯函数（替代 zod，无新依赖） |
| `lib/resolveFinal.ts` | 把 (extraction + proposals + reviews) 解析成最终 Requirement[]；含 warning 收集 |
| `lib/sessionStore.ts` | reviews Map 的持久化读写；debounce + 竞态保护 |
| `components/ProposalCard.tsx` | 渲染**单条**需求的合议卡（before/after + 状态按钮 + 编辑模式） |
| `components/ReviewProgress.tsx` | 顶部进度条 + "一键采纳剩余"小链接 |
| `app/page.tsx` | 全局 state（reviews Map）、orchestration、复评/下载触发 |

---

## Task 0: Moonshot prompt caching PoC（前置）

**目的：** 验证 §3.6 的核心假设——Moonshot 是否兼容 OpenAI/Anthropic 风格的 `cache_control: { type: "ephemeral" }`。结果决定 §3.2 token 表 cache 一栏是否成立。

**Files:**
- Create: `scripts/poc-moonshot-cache.mjs`
- Create: `docs/poc-results/2026-05-01-moonshot-cache.md`

- [ ] **Step 0.1: 写 PoC 脚本**

```js
// scripts/poc-moonshot-cache.mjs
import OpenAI from "openai";
import { readFileSync } from "fs";

const client = new OpenAI({
  apiKey: process.env.AI_API_KEY,
  baseURL: process.env.AI_BASE_URL,
});

const skillContent = readFileSync(".skills/presales-full-review/SKILL.md", "utf-8");
// 剥离 frontmatter
const systemPrompt = skillContent.replace(/^---\n[\s\S]*?\n---\n/, "").trim();

async function probe(label) {
  const start = Date.now();
  const resp = await client.chat.completions.create({
    model: process.env.AI_MODEL ?? "moonshot-v1-128k",
    messages: [
      { role: "system", content: systemPrompt, cache_control: { type: "ephemeral" } },
      { role: "user", content: "ping" },
    ],
    max_tokens: 50,
    temperature: 0,
  });
  const ms = Date.now() - start;
  console.log(`[${label}] usage:`, JSON.stringify(resp.usage), `latency=${ms}ms`);
  return resp.usage;
}

console.log("=== Probe 1（首次，应建立 cache）===");
await probe("first");
await new Promise((r) => setTimeout(r, 1000));
console.log("=== Probe 2（应命中 cache）===");
await probe("second");
```

- [ ] **Step 0.2: 跑 PoC**

Run: `node scripts/poc-moonshot-cache.mjs`

观察 `usage` 字段：
- 命中 cache 的迹象：`cached_tokens > 0` / `prompt_cache_hit_tokens > 0` / 类似命名
- 未命中：两次 prompt_tokens 完全相同，无额外字段

- [ ] **Step 0.3: 落 PoC 结果**

写 `docs/poc-results/2026-05-01-moonshot-cache.md`，记录：
- 跑了几次
- usage 字段全文
- 结论：命中 cache (✓) 或不支持 (✗)
- 若不支持：spec §3.2 cache 一栏作废，后续仍按非-cache 推进

- [ ] **Step 0.4: 跑 R2 baseline（旧架构漏报基线）**

用当前 3-call 架构跑 3 份测试文档（小/中/大复杂度），记录每份文档的 issue 数量、类型分布。结果写到 `docs/poc-results/2026-05-01-baseline-3call.md`。后续 Task 11 会跑同样 3 份在新架构上做 A/B。

**完成判定：** PoC 结果文档写出，已知 Moonshot caching 是否可用。

---

## Task 1: 拆除冗余代码（含连锁清理）

**目的：** 删 OptimizePanel + optimize 端点 + 死代码，腾出空间给新架构。**中间需保住 `npm run dev` 可编译**——所以不只是注释 JSX，所有引用 `OptimizeResult` / `OptimizePanel` / `RequirementRewrite` 的代码（state、handler、import、JSX）都要在本 Task 内一次性禁用，避免 Task 2 删类型时陷入连锁 TS 错误。

**Files:**
- Modify: `app/page.tsx` — 全面禁用 optimize 相关代码
- Delete: `components/OptimizePanel.tsx`
- Delete: `app/api/optimize/` (整目录)
- Delete: `lib/optimizePrompt.ts`
- Delete: `lib/scoreCore.ts`

- [ ] **Step 1.1: 列出 page.tsx 中所有 optimize 相关引用**

```bash
grep -n "OptimizePanel\|OptimizeResult\|optimize\|optimizeFocusSeq\|RequirementRewrite" app/page.tsx
```

把命中行号列下来作为 1.2 / 1.3 的修改清单。

- [ ] **Step 1.2: 在 page.tsx 注释掉所有 import 和 JSX 引用**

逐一处理 1.1 grep 出的位置：
- import OptimizePanel → `// import ...`
- `<OptimizePanel ... />` JSX 块 → `{/* ... */}`
- 顶栏"✦ 一键优化"按钮 → 整段 JSX 注释
- "优化此需求"按钮（每条 requirement 旁）→ 整段 JSX 注释

- [ ] **Step 1.3: 注释/删除所有 optimize 相关 state 和 handler**

- `const [optimizeFocusSeq, setOptimizeFocusSeq] = ...` → 注释整行
- 任何 `setOptimizeFocusSeq(...)` 调用 → 注释整行
- 任何引用 `OptimizeResult` 类型的 type annotation → 改成 `any`（临时；Task 9 grep `: any` 时清掉）

⚠️ **不要保留"暂时保留 optimizeFocusSeq 避免连锁错误"——一次性全部注释掉，因为 Task 2 会删 OptimizeResult 类型，留 state 反而增加 Task 2 的修复面**。

- [ ] **Step 1.4: 验证编译通过**

Run: `npm run dev`
Expected: ✓ Compiled / 无 TS 错误

如有 OptimizePanel/import path 相关错误，修注释直到编译通过。

- [ ] **Step 1.5: 删 components/OptimizePanel.tsx**

```bash
rm components/OptimizePanel.tsx
```
（如果 rm 被拒绝，提示用户手动删除该文件）

- [ ] **Step 1.6: 删 app/api/optimize/ 整目录**

```bash
rm -rf app/api/optimize
```

- [ ] **Step 1.7: 删 lib/optimizePrompt.ts 和 lib/scoreCore.ts**

```bash
rm lib/optimizePrompt.ts lib/scoreCore.ts
```

- [ ] **Step 1.8: 验证编译再次通过**

Run: `npm run dev`
Expected: ✓ Compiled / 无引用 broken 的错误

如果仍有错误，grep 全项目找还引用 OptimizePanel/OptimizeResult/optimize 的位置：
```bash
grep -rn "OptimizePanel\|OptimizeResult\|/api/optimize" app/ components/ lib/
```

**完成判定：** dev server 编译通过；grep 上述四个关键词在源码（非 docs）中 0 命中。

- [ ] **Step 1.9: checkpoint commit（Task -1 已建 git 时）**

```bash
git add -A && git commit -m "Task 1: 拆除 OptimizePanel + optimize endpoint + dead code"
```

---

## Task 2: 类型定义重构

**目的：** 锁定新数据契约。`Issue.rewrite` 保留作思考链局部输出（spec §3.3.3）；新增 `RequirementProposal` / `ProposalReview` / `ReviewStatus`；删 `OptimizeResult` / `RequirementRewrite`。

**Files:**
- Modify: `lib/types.ts`

- [ ] **Step 2.1: 重写 lib/types.ts**

替换为以下完整内容：

```ts
// 共享类型定义。前后端、组件间引用。

export interface Requirement {
  seq: number;
  name: string;
  platforms: string[];
  description: string;
  reason?: string;
}

export interface Extraction {
  project_name: string;
  delivery_date: string;
  client_contact: { name: string; contact_info: string };
  requirements: Requirement[];
}

export interface Dimension {
  name: string;
  score: number;
  max: number;
  comment: string;
}

export type IssueType = "ambiguity" | "missing_rule" | "dev_question" | "global";

export interface Issue {
  seq: number;            // 0 = 全局问题
  type: IssueType;
  priority: "高" | "中" | "低";
  quote: string;
  problem: string;
  rewrite: string;        // 保留：AI 思考链局部输出，前端 UI 不直接展示
}

export interface Scoring {
  total_score: number;
  grade: string;
  grade_label: string;
  dimensions: Dimension[];
  verdict: string;
  issues: Issue[];
}

/* ---------- 一键优化 / 合议相关 ---------- */

export interface RequirementProposal {
  seq: number;                       // 必须等于该 proposal 改写的原 requirement.seq
  proposed: { name: string; description: string; reason: string };
  related_issue_ids: number[];       // 应用了哪些 issues（数组下标）
  notes: string;                     // dev_question 类必填假设说明；其他可填空字符串
}

export type ReviewStatus = "pending" | "accepted" | "edited" | "rejected";

export interface ProposalReview {
  seq: number;
  status: ReviewStatus;
  finalContent?: { name: string; description: string; reason: string };
  preEditSnapshot?: {
    status: ReviewStatus;
    finalContent?: { name: string; description: string; reason: string };
  };
}

export interface FullResult {
  extraction: Extraction;
  scoring: Scoring;
  proposals: RequirementProposal[];
  meta?: {
    docLength?: number;
    clipped?: boolean;
    truncated?: boolean;
    model?: string;
    runId?: string;
  };
}
```

- [ ] **Step 2.2: 验证编译**

Run: `npm run dev`
Expected: ✓ Compiled

部分组件可能因为 `OptimizeResult` 等类型已删而报错——如果 page.tsx 还引用 `optimizeFocusSeq` 但相关 JSX 已注释，应该不会编译错。如有错误，按错误位置局部清理。

**完成判定：** dev server 编译通过；grep 0 命中：
```bash
grep -rn "OptimizeResult\|RequirementRewrite" app/ components/ lib/
```

---

## Task 3: resolveFinal 纯函数 + vitest 单测

**目的：** 把状态机解析成最终 Requirement[] 抽成纯函数，含 warning 收集。带 4 个测试 case 覆盖 spec §7 备忘 #1。

**Files:**
- Create: `lib/resolveFinal.ts`
- Create: `lib/resolveFinal.test.ts`
- Create: `vitest.config.ts`
- Modify: `package.json` — 加 vitest 到 devDependencies + test 脚本

- [ ] **Step 3.1: 安装 vitest**

```bash
npm install --save-dev vitest
```

- [ ] **Step 3.2: 写 vitest.config.ts**

```ts
import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts", "components/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
```

- [ ] **Step 3.3: 在 package.json scripts 加 test**

加一行：
```json
"test": "vitest run",
"test:watch": "vitest"
```

- [ ] **Step 3.4: 写 resolveFinal.test.ts（先写测试）**

```ts
import { describe, it, expect } from "vitest";
import { resolveFinal } from "./resolveFinal";
import type { Requirement, RequirementProposal, ProposalReview } from "./types";

const makeReq = (seq: number, suffix = ""): Requirement => ({
  seq,
  name: `R${seq}${suffix}`,
  platforms: ["web"],
  description: `desc${seq}${suffix}`,
  reason: `reason${seq}${suffix}`,
});

const makeProposal = (seq: number): RequirementProposal => ({
  seq,
  proposed: { name: `R${seq}-改`, description: `desc${seq}-改`, reason: `reason${seq}-改` },
  related_issue_ids: [0],
  notes: "",
});

describe("resolveFinal", () => {
  it("Case A: reviews 空 Map → 全返原文", () => {
    const reqs = [makeReq(1), makeReq(2)];
    const proposals = [makeProposal(1)];
    const reviews = new Map<number, ProposalReview>();

    const { requirements, warnings } = resolveFinal(reqs, proposals, reviews);

    expect(requirements).toEqual(reqs);
    expect(warnings).toEqual([]);
  });

  it("Case B: status=accepted 但 proposal 缺失 → 记 warning + 回退原文", () => {
    const reqs = [makeReq(1)];
    const proposals: RequirementProposal[] = []; // 没有任何 proposal
    const reviews = new Map<number, ProposalReview>([
      [1, { seq: 1, status: "accepted" }],
    ]);

    const { requirements, warnings } = resolveFinal(reqs, proposals, reviews);

    expect(requirements[0]).toEqual(reqs[0]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/req#1.*accepted.*proposal/i);
  });

  it("Case C: status=edited 但 finalContent 缺失 → 记 warning + 回退原文", () => {
    const reqs = [makeReq(1)];
    const proposals = [makeProposal(1)];
    const reviews = new Map<number, ProposalReview>([
      [1, { seq: 1, status: "edited" /* 故意缺 finalContent */ }],
    ]);

    const { requirements, warnings } = resolveFinal(reqs, proposals, reviews);

    expect(requirements[0]).toEqual(reqs[0]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/req#1.*edited.*finalContent/i);
  });

  it("Case E: status=rejected 但残留 finalContent → 应取原文（不变量违反时不爆炸）", () => {
    const reqs = [makeReq(1)];
    const proposals = [makeProposal(1)];
    // 违反不变量：rejected 但 finalContent 残留（理论上 ProposalCard 会清；但 resolveFinal 应防御）
    const reviews = new Map<number, ProposalReview>([
      [1, {
        seq: 1,
        status: "rejected",
        finalContent: { name: "脏数据", description: "脏", reason: "脏" },
      }],
    ]);
    const { requirements, warnings } = resolveFinal(reqs, proposals, reviews);
    // rejected 应直接走原文，不读 finalContent
    expect(requirements[0].name).toBe("R1");
    // 不强求 warning（可选）
  });

  it("Case D: 混合状态（accepted + edited + rejected + pending）正确解析", () => {
    const reqs = [makeReq(1), makeReq(2), makeReq(3), makeReq(4)];
    const proposals = [makeProposal(1), makeProposal(2), makeProposal(3), makeProposal(4)];
    const reviews = new Map<number, ProposalReview>([
      [1, { seq: 1, status: "accepted" }],
      [2, { seq: 2, status: "edited", finalContent: { name: "R2-我改", description: "desc2-我改", reason: "reason2-我改" } }],
      [3, { seq: 3, status: "rejected" }],
      [4, { seq: 4, status: "pending" }],
    ]);

    const { requirements, warnings } = resolveFinal(reqs, proposals, reviews);

    expect(warnings).toEqual([]);
    expect(requirements[0].name).toBe("R1-改");           // accepted → proposed
    expect(requirements[1].name).toBe("R2-我改");          // edited → finalContent
    expect(requirements[2].name).toBe("R3");              // rejected → 原文
    expect(requirements[3].name).toBe("R4");              // pending → 原文
  });
});
```

- [ ] **Step 3.5: 跑测试，看到全失败**

Run: `npm test`
Expected: 4 个 test 都 FAIL（resolveFinal 还没实现）

- [ ] **Step 3.6: 实现 resolveFinal**

Create `lib/resolveFinal.ts`:

```ts
import type {
  Requirement,
  RequirementProposal,
  ProposalReview,
} from "./types";

export interface ResolveResult {
  requirements: Requirement[];
  warnings: string[];
}

/**
 * 把 (原始需求 + AI 改写 proposals + 用户合议 reviews) 解析成最终用于交付/复评的 Requirement[]。
 *
 * 规则：
 * - status="pending" / "rejected" / 无 review → 用原始 requirement
 * - status="accepted" → 用对应 proposal.proposed；找不到 proposal 时记 warning 回退原文
 * - status="edited" → 用 review.finalContent；缺 finalContent 时记 warning 回退原文
 *
 * 不变量（来自 spec §3.5.5）：finalContent !== undefined ⟺ status === "edited"
 */
export function resolveFinal(
  origReqs: Requirement[],
  proposals: RequirementProposal[],
  reviews: Map<number, ProposalReview>,
): ResolveResult {
  const warnings: string[] = [];

  const requirements = origReqs.map((r) => {
    const review = reviews.get(r.seq);

    if (!review || review.status === "pending" || review.status === "rejected") {
      return r;
    }

    if (review.status === "edited") {
      if (!review.finalContent) {
        warnings.push(
          `req#${r.seq} status=edited 但 finalContent 缺失，回退原文（违反不变量）`,
        );
        return r;
      }
      return { ...r, ...review.finalContent };
    }

    if (review.status === "accepted") {
      const p = proposals.find((p) => p.seq === r.seq);
      if (!p) {
        warnings.push(
          `req#${r.seq} status=accepted 但找不到对应 proposal（invariant violated）`,
        );
        return r;
      }
      return { ...r, ...p.proposed };
    }

    return r;
  });

  return { requirements, warnings };
}
```

- [ ] **Step 3.7: 跑测试，全通过**

Run: `npm test`
Expected: 4 passed

如果某个 case 失败，回到 Step 3.6 改实现，再跑。

**完成判定：** vitest 4 个 case 全过。

---

## Task 4: SKILL.md 改造

**目的：** 加 Step 4.5「为有问题的需求写 proposal」+ schema 加 proposals + 瘦身 ~13%。详见 spec §3.4。

**Files:**
- Modify: `.skills/presales-full-review/SKILL.md`

- [ ] **Step 4.1: 在现有 SKILL.md 的 Step 4 之后、Step 5 之前，插入新 Step 4.5**

完整内容（直接复用 lib/optimizePrompt.ts 中已存的"禁敷衍措辞"规则，融合到 SKILL.md）：

```markdown
---

### Step 4.5：为有问题的需求写 proposal（强制）

完成 Step 3 + Step 4 之后，对**每条至少有一个 issue 的 requirement**，必须输出一份完整改写版到顶层 `proposals[]` 数组。每条 proposal 把该需求所有相关 issue 的 rewrite **融合**到改写后的 description / reason / name 中——不是简单拼接，是要让改写后的文本通顺、自洽、信息完整。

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
```

- [ ] **Step 4.2: 修改 SKILL.md 的输出 schema 部分，加 proposals 字段**

定位 SKILL.md 中"## 输出格式"那一节的 JSON 模板，把外层结构改为：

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
  "scoring": {
    "total_score": 0,
    "grade": "",
    "grade_label": "",
    "dimensions": [
      {"name": "业务场景完整性", "score": 0, "max": 30, "comment": ""},
      {"name": "规则完整性", "score": 0, "max": 35, "comment": ""},
      {"name": "操作步骤可执行性", "score": 0, "max": 20, "comment": ""},
      {"name": "边界与异常处理", "score": 0, "max": 15, "comment": ""}
    ],
    "verdict": "",
    "issues": [
      {
        "seq": 1,
        "type": "ambiguity",
        "priority": "高",
        "quote": "",
        "problem": "",
        "rewrite": ""
      }
    ]
  },
  "proposals": [
    {
      "seq": 1,
      "proposed": {
        "name": "",
        "description": "",
        "reason": ""
      },
      "related_issue_ids": [0, 1],
      "notes": ""
    }
  ]
}
```

- [ ] **Step 4.3: 在自检章节增加第 8 条**

定位"## 自检（输出前最后一步）"，把 7 条改为 8 条，新增第 8 条：

```markdown
8. **Proposals 检查**：每条至少有一个 issue 的 requirement，是否都在 proposals 中给出了完整改写？改写文本是否含模糊词或敷衍措辞？dev_question 类 issue 的假设是否写进了 notes？
```

- [ ] **Step 4.4: 瘦身（必做）**

按 spec §3.4.3 表格合并各章节冗余嘱咐，把 SKILL.md 从 ~4085 token 压到 ~3550（-13%）。具体：

| 章节 | 改动 |
|---|---|
| 介绍段 | 合并连续的"输出克制 / 评审强制度"两段为一段 |
| Step 2 抽取规范 | 把"涉及端规范化"小表合并到字段说明里 |
| Step 4 跨扫描 | 删除每段的"每发现一对/一组就报"重复嘱咐，合并为通用规则 |
| Step 5 评分 | 4 个维度的扣分表头合并表头格式（"满分"/"扣分规则"列共用） |
| 字段填写规范 | 合并相邻同类字段的规范条目 |
| 自检 | 8 条不变（已扩到 8 条） |

完成后用 `wc -m .skills/presales-full-review/SKILL.md` 验证字符数从 ~8200 降到 ~7100 左右。

- [ ] **Step 4.5: 验证 SKILL.md 仍可被 `/api/score` 正常加载**

Run: `npm run dev`
打开 [http://localhost:3000](http://localhost:3000)，传一份测试 docx，看 `/api/score` 返回是否含 `proposals` 字段（dev tools network 看响应）。

**完成判定：** SKILL.md 含 Step 4.5 + 8 条自检 + 输出 schema 含 proposals；一次真实评分调用返回的 JSON 含 proposals 数组（即便为空）。

---

## Task 5: score 路由加 schema 校验 + cache_control

**目的：** 在 `/api/score` 加 runtime 契约校验（防 AI 输出偏离契约），并在 system message 上挂 cache_control（PoC 通过时）。**不引入 zod**——用本项目自写的纯函数（避免增加依赖）。

**Files:**
- Modify: `app/api/score/route.ts`
- Create: `lib/sanitize.ts`
- Create: `lib/sanitize.test.ts`

- [ ] **Step 5.1: 在 lib/sanitize.ts 写纯函数 + 单测**

直接写小型契约校验函数（无新依赖）：

Create `lib/sanitize.ts`:

```ts
import type { RequirementProposal, Issue } from "./types";

/**
 * 校验 + 清洗 AI 输出的 proposals：
 * - 剔除 seq 不在 validSeqs 中的 proposal（违反 §3.3.1 契约 #1）
 * - 剔除 proposed.name/description/reason 任意为空字符串的 proposal
 * - 返回 {clean, dropped} 让调用方记日志
 */
export function sanitizeProposals(
  proposals: unknown,
  validSeqs: Set<number>,
): { clean: RequirementProposal[]; dropped: { seq: unknown; reason: string }[] } {
  if (!Array.isArray(proposals)) return { clean: [], dropped: [] };
  const clean: RequirementProposal[] = [];
  const dropped: { seq: unknown; reason: string }[] = [];

  for (const p of proposals) {
    if (!p || typeof p !== "object") {
      dropped.push({ seq: undefined, reason: "non-object" });
      continue;
    }
    const pp = p as Record<string, unknown>;
    if (typeof pp.seq !== "number" || !validSeqs.has(pp.seq)) {
      dropped.push({ seq: pp.seq, reason: "seq 不在有效 requirements 集合内" });
      continue;
    }
    const proposed = pp.proposed as Record<string, unknown> | undefined;
    if (!proposed || typeof proposed.name !== "string" || typeof proposed.description !== "string" || typeof proposed.reason !== "string") {
      dropped.push({ seq: pp.seq, reason: "proposed 字段缺失或类型错误" });
      continue;
    }
    if (!proposed.description.trim()) {
      dropped.push({ seq: pp.seq, reason: "proposed.description 为空" });
      continue;
    }
    clean.push({
      seq: pp.seq,
      proposed: {
        name: proposed.name as string,
        description: proposed.description as string,
        reason: proposed.reason as string,
      },
      related_issue_ids: Array.isArray(pp.related_issue_ids) ? pp.related_issue_ids.filter((x) => typeof x === "number") as number[] : [],
      notes: typeof pp.notes === "string" ? pp.notes : "",
    });
  }
  return { clean, dropped };
}
```

Create `lib/sanitize.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { sanitizeProposals } from "./sanitize";

describe("sanitizeProposals", () => {
  it("剔除非法 seq", () => {
    const { clean, dropped } = sanitizeProposals(
      [{ seq: 99, proposed: { name: "n", description: "d", reason: "r" }, related_issue_ids: [], notes: "" }],
      new Set([1, 2, 3]),
    );
    expect(clean).toEqual([]);
    expect(dropped).toHaveLength(1);
    expect(dropped[0].reason).toMatch(/不在有效/);
  });

  it("剔除 description 为空", () => {
    const { clean } = sanitizeProposals(
      [{ seq: 1, proposed: { name: "n", description: "  ", reason: "r" }, related_issue_ids: [], notes: "" }],
      new Set([1]),
    );
    expect(clean).toEqual([]);
  });

  it("正常通过", () => {
    const { clean, dropped } = sanitizeProposals(
      [{ seq: 1, proposed: { name: "n", description: "d", reason: "r" }, related_issue_ids: [0, 1], notes: "x" }],
      new Set([1]),
    );
    expect(clean).toHaveLength(1);
    expect(dropped).toEqual([]);
  });

  it("非数组输入返回空", () => {
    expect(sanitizeProposals(null, new Set([1])).clean).toEqual([]);
    expect(sanitizeProposals(undefined, new Set([1])).clean).toEqual([]);
  });
});
```

跑测试：`npm test`，4 个 case 全过。

- [ ] **Step 5.3: 在 score route 加 cache_control（仅 PoC 通过时）**

定位 `app/api/score/route.ts` 中 `client.chat.completions.create({ ... })` 调用，把 system message 行从：
```ts
{ role: "system", content: systemPrompt },
```
改为：
```ts
{ role: "system", content: systemPrompt, cache_control: { type: "ephemeral" } } as any,
```

注：用 `as any` 是因为 OpenAI SDK 的 TS 类型可能没声明 cache_control（视版本）。

**如果 Task 0 PoC 显示 Moonshot 不支持**：本步跳过，不挂 cache_control。

- [ ] **Step 5.4: 在解析 JSON 后调 sanitizeProposals + 契约 enforcement**

定位 `tryParse(raw)` 后的 `result = parsed.value` 段落，在 `return finalize(NextResponse.json({ result, ... }))` 之前插入：

```ts
import { sanitizeProposals } from "@/lib/sanitize";

// 契约校验：proposals[].seq 必须 ⊆ extraction.requirements[].seq
const ext = (result as any)?.extraction;
if (ext?.requirements) {
  const validSeqs = new Set<number>(ext.requirements.map((r: any) => r.seq));
  const { clean, dropped } = sanitizeProposals((result as any).proposals, validSeqs);
  (result as any).proposals = clean;
  if (dropped.length > 0) {
    console.warn(`[score] 剔除 ${dropped.length} 条非法 proposal:`, dropped);
  }
}
```

- [ ] **Step 5.5: 透传 finish_reason=length（spec R1）**

定位检测到 `truncated` 的现有逻辑（已在 route.ts 中存在）。把 finalize 返回的 NextResponse 加一个 `meta.truncated: true` 字段（如果还没加）：

```ts
return finalize(
  NextResponse.json({
    result,
    runId,
    meta: {
      docLength: docText.length,
      clipped: clipped.length < docText.length,
      truncated,        // ← 透传给前端
      model,
      runId,
    },
  }),
  { result }
);
```

前端 ReviewWorkbench 在 result.meta.truncated === true 时顶部弹一条警告条："文档过长，AI 输出被截断。建议拆分为 ≤8 需求/份后重传"。（在 Task 9 补做）

- [ ] **Step 5.6: 验证编译 + 真实调一次**

Run: `npm run dev`
传一份 docx，看 `/api/score` 返回 JSON 是否含 proposals 数组、且每条 seq 在 extraction.requirements seq 集合内。

**完成判定：** dev server 编译通过；一次真实评分返回有效 proposals。

---

## Task 6: rescore 路由加 cache_control

**目的：** rescore 端点共享同一份 SKILL.md，cache 命中可省 token。

**Files:**
- Modify: `app/api/rescore/route.ts`

- [ ] **Step 6.1: 在 rescore route 加 cache_control**

定位 `app/api/rescore/route.ts` 中 `client.chat.completions.create({ ... })` 调用，同 Task 5 步骤 5.3 改 system message。

**如果 PoC 失败**：跳过此步。

- [ ] **Step 6.2: 验证编译 + rescore 调用正常**

Run: `npm run dev`
评分一次后点"复评"按钮（如果 page.tsx 此时还没新逻辑则用 curl 测）：
```bash
curl -X POST http://localhost:3000/api/rescore \
  -H "content-type: application/json" \
  -d '{"extraction":{"project_name":"测试","delivery_date":"","client_contact":{"name":"","contact_info":""}},"requirements":[{"seq":1,"name":"测试需求","platforms":["web"],"description":"测试描述","reason":"测试原因"}]}'
```
Expected: HTTP 200，返回正常 result。

**完成判定：** rescore 调用返回 200，dev server log 看到 cache_control header（如果 PoC 通过）。

---

## Task 7: ProposalCard 组件

**目的：** 单条需求合议卡。spec §3.5 + §7 备忘 #3（proposal 缺失兜底）+ §3.5.5（edited→accepted confirm）+ §3.5.8（"复制 AI 版"按钮）。

**Files:**
- Create: `components/ProposalCard.tsx`
- Read: `tailwind.config.ts`（确认色彩 token 可用）

- [ ] **Step 7.0: 确认 tailwind.config.ts 含所需色彩 token**

```bash
grep -E "accent|warn|ok|rule|surface|ink" tailwind.config.ts
```

预期 token：`surface` / `surface-2` / `surface-3` / `ink` / `ink-soft` / `ink-mute` / `ink-faint` / `rule` / `rule-strong` / `accent` / `accent-deep` / `accent-tint` / `ok` / `warn` / `bad`。

如缺失，在 tailwind.config.ts 的 colors 节补齐对应 OKLCH 值（参考 spec §3.5 设计 token 或现有 OKLCH 定义）。

- [ ] **Step 7.1: 写 ProposalCard 组件（含 confirm + 复制按钮）**

```tsx
"use client";

import { useState } from "react";
import type { Requirement, RequirementProposal, ProposalReview, Issue } from "@/lib/types";

interface Props {
  requirement: Requirement;
  proposal: RequirementProposal | null;       // null = 该 requirement 无 issue / 兜底分支
  relatedIssues: Issue[];                      // 用于在卡里展示 issues 列表
  review: ProposalReview;                       // 必有，至少 status=pending
  onChange: (next: ProposalReview) => void;
}

const STATUS_META: Record<ProposalReview["status"], { dot: string; label: string }> = {
  pending: { dot: "oklch(0.50 0.16 45)", label: "待合议" },
  accepted: { dot: "oklch(0.52 0.10 145)", label: "已采纳" },
  edited: { dot: "oklch(0.55 0.13 240)", label: "已修改" },
  rejected: { dot: "oklch(0.62 0.008 60)", label: "已拒绝" },
};

export default function ProposalCard({ requirement, proposal, relatedIssues, review, onChange }: Props) {
  const [editMode, setEditMode] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftReason, setDraftReason] = useState("");

  // 兜底：proposal 缺失（违反契约 §3.3.1 #2）
  if (!proposal) {
    return (
      <article className="border border-rule px-5 py-4 mb-4">
        <div className="flex items-baseline justify-between mb-2">
          <h3 className="text-base font-medium">
            <span className="text-ink-mute mr-2 num">{String(requirement.seq).padStart(2, "0")}</span>
            {requirement.name}
          </h3>
          <span className="text-xs text-ink-mute italic">无可合议项</span>
        </div>
        <p className="text-sm text-ink-soft leading-relaxed mb-1">{requirement.description}</p>
        {requirement.reason && (
          <p className="text-sm text-ink-mute leading-relaxed">
            <span className="text-ink-faint mr-1">背景</span>
            {requirement.reason}
          </p>
        )}
        <p className="text-xs text-ink-faint mt-2">AI 未对此条给出改写建议。</p>
      </article>
    );
  }

  const meta = STATUS_META[review.status];
  const isPending = review.status === "pending";

  const startEdit = () => {
    // 进入编辑模式时存快照
    const cur =
      review.status === "edited" && review.finalContent
        ? review.finalContent
        : proposal.proposed;
    setDraftName(cur.name);
    setDraftDesc(cur.description);
    setDraftReason(cur.reason);
    onChange({
      ...review,
      preEditSnapshot: { status: review.status, finalContent: review.finalContent },
    });
    setEditMode(true);
  };

  const cancelEdit = () => {
    if (review.preEditSnapshot) {
      onChange({
        seq: review.seq,
        status: review.preEditSnapshot.status,
        finalContent: review.preEditSnapshot.finalContent,
        // preEditSnapshot 清空
      });
    }
    setEditMode(false);
  };

  const saveEdit = () => {
    onChange({
      seq: review.seq,
      status: "edited",
      finalContent: { name: draftName, description: draftDesc, reason: draftReason },
      // preEditSnapshot 清空
    });
    setEditMode(false);
  };

  const accept = () => {
    // spec §3.5.5：edited → accepted 弹 confirm "你的修改将被丢弃"
    if (review.status === "edited" && review.finalContent) {
      const yes = window.confirm("切换到「采纳 AI 版」会丢弃你刚才编辑的内容，确定？");
      if (!yes) return;
    }
    onChange({ seq: review.seq, status: "accepted" /* finalContent: undefined */ });
  };

  const reject = () => {
    if (review.status === "edited" && review.finalContent) {
      const yes = window.confirm("切换到「拒绝保留原文」会丢弃你刚才编辑的内容，确定？");
      if (!yes) return;
    }
    onChange({ seq: review.seq, status: "rejected" /* finalContent: undefined */ });
  };

  const copyAI = async () => {
    // spec §3.5.8：复制 AI 版（保留功能，名字改为"复制 AI 版"）
    const content =
      review.status === "edited" && review.finalContent
        ? review.finalContent
        : proposal.proposed;
    const text = `【${content.name}】\n${content.description}\n\n背景：${content.reason}`;
    try {
      await navigator.clipboard.writeText(text);
      // 简单视觉反馈（也可改为 toast）
      console.log(`[ProposalCard] 已复制 req#${review.seq}`);
    } catch {
      /* noop */
    }
  };

  return (
    <article
      className={`border ${isPending ? "border-l-2 border-l-accent border-y-rule border-r-rule" : "border-rule"} px-5 py-4 mb-4`}
    >
      <div className="flex items-baseline justify-between mb-3">
        <h3 className="text-base font-medium">
          <span className="text-ink-mute mr-2 num">{String(requirement.seq).padStart(2, "0")}</span>
          {requirement.name}
          {Array.isArray(requirement.platforms) &&
            requirement.platforms.map((p) => (
              <span key={p} className="text-xs text-ink-mute border border-rule px-1.5 py-0.5 ml-2">
                {p}
              </span>
            ))}
        </h3>
        <span className="flex items-center gap-3">
          <button
            type="button"
            onClick={copyAI}
            className="text-xs text-ink-mute hover:text-accent transition-colors duration-150"
            title="复制 AI 改写后的版本到剪贴板"
          >
            复制 AI 版
          </button>
          <span className="flex items-center gap-1.5 text-xs">
            <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ background: meta.dot }} />
            <span className="text-ink-soft">● {meta.label}</span>
          </span>
        </span>
      </div>

      {/* 编辑模式 */}
      {editMode ? (
        <div className="space-y-3">
          <input
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            className="w-full text-sm border border-rule px-3 py-2 focus:outline-none focus:border-ink"
            placeholder="标题"
          />
          <textarea
            value={draftDesc}
            onChange={(e) => setDraftDesc(e.target.value)}
            className="w-full h-32 text-sm border border-rule px-3 py-2 focus:outline-none focus:border-ink resize-none"
            placeholder="描述"
          />
          <textarea
            value={draftReason}
            onChange={(e) => setDraftReason(e.target.value)}
            className="w-full h-20 text-sm border border-rule px-3 py-2 focus:outline-none focus:border-ink resize-none"
            placeholder="业务背景"
          />
          <div className="flex justify-end gap-2">
            <button onClick={cancelEdit} className="text-xs text-ink-mute hover:text-ink px-3 h-7">
              取消
            </button>
            <button
              onClick={saveEdit}
              className="text-xs font-medium text-surface bg-ink hover:bg-accent px-3 h-7 transition-colors duration-150"
            >
              保存为合议结果
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* before / after */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <div className="bg-surface-2 border border-rule px-3 py-2 text-sm">
              <div className="text-[10px] tracking-wider text-ink-faint mb-1">原文</div>
              <div className="text-ink-soft leading-relaxed">{requirement.description}</div>
              {requirement.reason && (
                <div className="text-xs text-ink-mute mt-2">
                  <span className="text-ink-faint mr-1">背景</span>
                  {requirement.reason}
                </div>
              )}
            </div>
            <div className="bg-accent-tint/40 border border-accent/30 px-3 py-2 text-sm">
              <div className="text-[10px] tracking-wider text-accent mb-1">AI 建议</div>
              <div className="text-ink leading-relaxed">
                {review.status === "edited" && review.finalContent
                  ? review.finalContent.description
                  : proposal.proposed.description}
              </div>
              {(review.status === "edited" ? review.finalContent?.reason : proposal.proposed.reason) && (
                <div className="text-xs text-ink-mute mt-2">
                  <span className="text-ink-faint mr-1">背景</span>
                  {review.status === "edited" ? review.finalContent?.reason : proposal.proposed.reason}
                </div>
              )}
            </div>
          </div>

          {/* 关联 issues */}
          {relatedIssues.length > 0 && (
            <details className="mb-3">
              <summary className="text-xs text-ink-mute cursor-pointer hover:text-ink">
                关联 issues ({relatedIssues.length})
              </summary>
              <ul className="mt-2 space-y-1 text-xs">
                {relatedIssues.map((it, i) => (
                  <li key={i} className="text-ink-soft">
                    [{it.priority}] {it.problem}
                  </li>
                ))}
              </ul>
            </details>
          )}

          {/* 备注 */}
          {proposal.notes && (
            <div className="text-xs text-ink-soft px-3 py-2 mb-3 border-l-2 border-warn bg-warn/5">
              <span className="uppercase tracking-wider text-warn mr-2">备注</span>
              {proposal.notes}
            </div>
          )}

          {/* 操作按钮 */}
          <div className="flex gap-2 justify-end">
            <button
              onClick={accept}
              className={`text-xs h-7 px-3 transition-colors duration-150 ${
                review.status === "accepted"
                  ? "bg-ok/10 text-ok border border-ok"
                  : "border border-rule-strong text-ink hover:bg-surface-2"
              }`}
            >
              采纳 AI 版
            </button>
            <button
              onClick={startEdit}
              className={`text-xs h-7 px-3 border transition-colors duration-150 ${
                review.status === "edited"
                  ? "bg-ink/5 text-ink border-ink"
                  : "border-rule-strong text-ink hover:bg-surface-2"
              }`}
            >
              {review.status === "edited" ? "再编辑" : "改后采纳"}
            </button>
            <button
              onClick={reject}
              className={`text-xs h-7 px-3 transition-colors duration-150 ${
                review.status === "rejected"
                  ? "bg-ink-mute/10 text-ink-mute border border-ink-mute"
                  : "border border-rule-strong text-ink-mute hover:bg-surface-2"
              }`}
            >
              拒绝保留原文
            </button>
          </div>
        </>
      )}
    </article>
  );
}
```

- [ ] **Step 7.2: 验证编译**

Run: `npm run dev`
Expected: ✓ Compiled，无 TS 错误

**完成判定：** 文件编译过；组件还没接到 page.tsx 不影响主流程。

---

## Task 8: ReviewProgress 组件

**目的：** 顶部进度条 + "一键采纳剩余"小链接。spec §3.5.4 + §3.5.7。

**Files:**
- Create: `components/ReviewProgress.tsx`

- [ ] **Step 8.1: 写 ReviewProgress**

```tsx
"use client";

import type { ProposalReview } from "@/lib/types";

interface Props {
  reviews: Map<number, ProposalReview>;
  totalProposals: number;
  onAcceptRemaining: () => void; // 一键采纳所有 pending
}

export default function ReviewProgress({ reviews, totalProposals, onAcceptRemaining }: Props) {
  if (totalProposals === 0) {
    return (
      <div className="px-5 py-3 border border-rule bg-surface-2 mb-6">
        <span className="text-sm text-ink">
          ✓ 本文档无需合议，可直接下载。
        </span>
      </div>
    );
  }

  let pending = 0;
  let accepted = 0;
  let edited = 0;
  let rejected = 0;
  reviews.forEach((r) => {
    if (r.status === "pending") pending++;
    else if (r.status === "accepted") accepted++;
    else if (r.status === "edited") edited++;
    else if (r.status === "rejected") rejected++;
  });

  const reviewed = accepted + edited + rejected;
  const hasReviewedAtLeastOne = reviewed > 0;

  return (
    <div className="px-5 py-3 border border-rule bg-surface-2 mb-6 flex items-center justify-between gap-4">
      <div className="text-sm text-ink-soft">
        已合议 <span className="num font-medium text-ink">{reviewed}</span>
        <span className="text-ink-mute"> / {totalProposals}</span>
        {pending > 0 && (
          <span className="ml-3 inline-flex items-center gap-1 text-accent">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-accent" />
            待合议 <span className="num">{pending}</span>
          </span>
        )}
        {rejected > 0 && (
          <span className="ml-3 text-ink-mute">已拒绝 <span className="num">{rejected}</span></span>
        )}
      </div>

      {hasReviewedAtLeastOne && pending > 0 && (
        <button
          type="button"
          onClick={onAcceptRemaining}
          className="text-xs text-ink-mute hover:text-accent transition-colors duration-150"
          title="把剩余 pending 全部标为采纳 AI 版"
        >
          一键采纳剩余 {pending} 条
        </button>
      )}
    </div>
  );
}
```

- [ ] **Step 8.2: 验证编译**

Run: `npm run dev`
Expected: ✓ Compiled

**完成判定：** 文件编译过。

---

## Task 9: page.tsx 重写整合合议工作台

**目的：** 删旧的 OptimizePanel 引用、修改建议/需求抽取双 Tab，整合 ProposalCard + ReviewProgress 成合议工作台。spec §3.5。

这是工作量最大的一步。**完成后必须 grep `: any` 清理 Task 2 留下的临时类型。**

**Files:**
- Modify: `app/page.tsx`

- [ ] **Step 9.1: 重写 page.tsx**

由于 page.tsx 当前 ~30KB，整体重写有风险。建议**渐进式**：

1. 先把 result 态的 JSX 块用 `<NewWorkbench result={result} runId={runId} />` 占位调用替换
2. 把 NewWorkbench 写在文件末尾或拆成 components/ReviewWorkbench.tsx
3. 删除旧的 modeTabs / extraction tab / 改写建议 tab JSX 和相关 state

新建 `components/ReviewWorkbench.tsx`（推荐拆出，避免 page.tsx 进一步膨胀）：

```tsx
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FullResult, ProposalReview } from "@/lib/types";
import { resolveFinal } from "@/lib/resolveFinal";
import { makeReviewsWriter } from "@/lib/sessionStore";
import ProposalCard from "@/components/ProposalCard";
import ReviewProgress from "@/components/ReviewProgress";

interface Props {
  result: FullResult;
  runId: string | null;
  fileName: string;
  onReset: () => void;
  onShowLog: () => void;
}

export default function ReviewWorkbench({ result, runId, fileName, onReset, onShowLog }: Props) {
  const { extraction, scoring, proposals } = result;

  // 初始化 reviews：所有 proposal 都预填 pending（避免 §3.5.4 那个 bug）
  const [reviews, setReviews] = useState<Map<number, ProposalReview>>(() => {
    const m = new Map<number, ProposalReview>();
    proposals.forEach((p) => m.set(p.seq, { seq: p.seq, status: "pending" }));
    return m;
  });

  // 复评结果
  const [newScoring, setNewScoring] = useState<typeof scoring | null>(null);
  const [rescoring, setRescoring] = useState(false);
  const [downloading, setDownloading] = useState(false);

  // 解锁判定（§3.5.4）
  const allReviewed =
    proposals.length === 0 ||
    proposals.every((p) => {
      const r = reviews.get(p.seq);
      return r && r.status !== "pending";
    });

  const updateReview = (next: ProposalReview) => {
    setReviews((prev) => {
      const m = new Map(prev);
      m.set(next.seq, next);
      return m;
    });
    setNewScoring(null); // 任何编辑后旧的复评结果失效
  };

  const acceptRemaining = () => {
    setReviews((prev) => {
      const m = new Map(prev);
      proposals.forEach((p) => {
        const r = m.get(p.seq);
        if (r?.status === "pending") {
          m.set(p.seq, { seq: p.seq, status: "accepted" });
        }
      });
      return m;
    });
  };

  const { requirements: effectiveRequirements, warnings: resolveWarnings } = useMemo(() => {
    return resolveFinal(extraction.requirements, proposals, reviews);
  }, [extraction.requirements, proposals, reviews]);

  // spec §3.3.4：调用方应"控制台 warn + UI 弹一个隐藏统计（开发期诊断用）"
  useEffect(() => {
    if (resolveWarnings.length > 0) {
      console.warn("[ReviewWorkbench] resolveFinal warnings:", resolveWarnings);
    }
  }, [resolveWarnings]);

  const doRescore = async () => {
    setRescoring(true);
    try {
      const res = await fetch("/api/rescore", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          extraction,
          requirements: effectiveRequirements,
          origin_run_id: runId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "复评失败");
      setNewScoring(data.result?.scoring);
    } catch (e) {
      alert(`复评失败：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setRescoring(false);
    }
  };

  const doDownload = async () => {
    setDownloading(true);
    try {
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ extraction, requirements: effectiveRequirements }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error ?? "导出失败");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const cd = res.headers.get("Content-Disposition") ?? "";
      const m = cd.match(/filename="([^"]+)"/);
      a.download = m ? decodeURIComponent(m[1]) : "需求确认单-修订版.docx";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      // spec §3.5.6：下载成功后弹"是否清空合议"
      const clear = window.confirm("docx 已下载。是否清空当前合议状态（清除后无法找回）？");
      if (clear && runId) {
        // 由 page.tsx 的 reset 路径触发清除（通过 onReset）
        // 或：直接在这里调用 sessionStore.clear（Task 10 接入后）
        onReset();
      }
    } catch (e) {
      alert(`下载失败：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setDownloading(false);
    }
  };

  // 离开页面前 confirm
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!allReviewed) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [allReviewed]);

  return (
    <div className="flex">
      {/* 左：合议工作台 */}
      <section className="flex-1 min-w-0 px-6 sm:px-10 py-10 max-w-4xl">
        <div className="mb-8 pb-6 border-b border-rule">
          <div className="text-xs text-ink-mute mb-2">📄 {fileName}</div>
          <h2 className="text-xl font-semibold tracking-tight">{extraction.project_name || "需求确认单"}</h2>
          {scoring.verdict && (
            <p className="text-sm text-ink-soft mt-3 leading-relaxed max-w-[65ch]">{scoring.verdict}</p>
          )}
        </div>

        {/* spec R1：finish_reason=length 警告条 */}
        {result.meta?.truncated && (
          <div className="mb-6 px-4 py-3 border-l-2 border-warn bg-warn/5 text-sm text-ink">
            <span className="uppercase tracking-wider text-warn mr-2 text-xs">输出截断</span>
            文档过长，AI 输出被截断（部分 issue 或 proposal 可能不全）。建议拆分文档为 ≤8 需求/份后重传。
          </div>
        )}

        <ReviewProgress
          reviews={reviews}
          totalProposals={proposals.length}
          onAcceptRemaining={acceptRemaining}
        />

        {/* 有 proposal 的需求 */}
        {extraction.requirements
          .filter((r) => proposals.some((p) => p.seq === r.seq))
          .map((r) => {
            const p = proposals.find((pp) => pp.seq === r.seq) ?? null;
            const relatedIssues = scoring.issues.filter(
              (it) => p?.related_issue_ids.includes(scoring.issues.indexOf(it)) ?? false,
            );
            const review =
              reviews.get(r.seq) ?? { seq: r.seq, status: "pending" as const };
            return (
              <ProposalCard
                key={r.seq}
                requirement={r}
                proposal={p}
                relatedIssues={relatedIssues}
                review={review}
                onChange={updateReview}
              />
            );
          })}

        {/* 无 proposal 的需求折叠 */}
        {extraction.requirements.some((r) => !proposals.some((p) => p.seq === r.seq)) && (
          <details className="mt-8 text-sm">
            <summary className="cursor-pointer text-ink-mute hover:text-ink">
              无问题需求（折叠） ▸{" "}
              {extraction.requirements
                .filter((r) => !proposals.some((p) => p.seq === r.seq))
                .map((r) => String(r.seq).padStart(2, "0"))
                .join(", ")}
            </summary>
            <div className="mt-3 space-y-2">
              {extraction.requirements
                .filter((r) => !proposals.some((p) => p.seq === r.seq))
                .map((r) => (
                  <div key={r.seq} className="px-3 py-2 border-b border-rule text-sm">
                    <span className="num text-ink-mute mr-2">{String(r.seq).padStart(2, "0")}</span>
                    <span className="text-ink">{r.name}</span>
                  </div>
                ))}
            </div>
          </details>
        )}
      </section>

      {/* 右：评分 + 操作 */}
      <aside className="hidden lg:block w-[22rem] shrink-0 border-l border-rule bg-surface-2">
        <div className="sticky top-0 px-6 py-8 space-y-6">
          <div>
            <div className="text-xs uppercase tracking-wider text-ink-mute mb-2">原分</div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-semibold num">{scoring.total_score}</span>
              <span className="text-sm text-ink-mute">/ 100</span>
              <span className="ml-2 text-sm text-ink">{scoring.grade}</span>
            </div>
          </div>

          {newScoring && (
            <div className="border-t border-rule pt-4">
              <div className="text-xs uppercase tracking-wider text-ink-mute mb-2">复评后</div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-semibold num">{newScoring.total_score}</span>
                <span className="text-sm text-ink-mute">/ 100</span>
                <span
                  className={`ml-2 text-sm num ${
                    newScoring.total_score >= scoring.total_score ? "text-ok" : "text-bad"
                  }`}
                >
                  {newScoring.total_score >= scoring.total_score ? "+" : ""}
                  {newScoring.total_score - scoring.total_score}
                </span>
              </div>
            </div>
          )}

          <div className="border-t border-rule pt-4 space-y-2">
            <button
              type="button"
              onClick={doRescore}
              disabled={!allReviewed || rescoring}
              title={!allReviewed ? "请先合议完所有改写建议" : ""}
              className="w-full h-9 px-4 text-sm border border-rule-strong hover:bg-surface disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150"
            >
              {rescoring ? "复评中…" : "复评（可选）"}
            </button>
            <button
              type="button"
              onClick={doDownload}
              disabled={!allReviewed || downloading}
              title={!allReviewed ? "请先合议完所有改写建议" : ""}
              className="w-full h-9 px-4 text-sm font-medium text-surface bg-ink hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150"
            >
              {downloading ? "生成中…" : "下载新 docx"}
            </button>
          </div>

          <div className="border-t border-rule pt-4 space-y-2 text-xs">
            <button onClick={onShowLog} className="text-ink-mute hover:text-accent">
              · 诊断（查看本次评分日志）
            </button>
            <button onClick={onReset} className="text-ink-mute hover:text-ink">
              · 评分新文档
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
```

- [ ] **Step 9.2: 在 app/page.tsx 中删除旧的 result 态 JSX，改用 ReviewWorkbench**

定位 page.tsx 中 `result && sc && ex && (...)` 那个大块 JSX，整体替换为：

```tsx
{result && (
  <ReviewWorkbench
    result={result}
    runId={runId}
    fileName={file?.name ?? "input.txt"}
    onReset={reset}
    onShowLog={() => setShowLog(true)}
  />
)}
```

并删除：
- `view`, `setView` state (`"suggestions" | "extraction"`)
- `optimizeFocusSeq`, `setOptimizeFocusSeq` state（已不用）
- 顶栏"一键优化"按钮
- 之前 Task 1 注释掉的 OptimizePanel JSX（彻底删除）

保留 RunLogPanel（诊断功能）。

import 加上 `import ReviewWorkbench from "@/components/ReviewWorkbench";`

- [ ] **Step 9.3: grep `: any` 清掉 Task 2 留下的临时类型**

```bash
grep -n ": any" app/page.tsx components/ lib/
```

逐个替换为正确类型。如果某处 `as any` 是为了 cache_control（OpenAI SDK 类型不全），保留；其他都消除。

- [ ] **Step 9.4: 验证全流程编译 + 真实评分**

Run: `npm run dev`
打开 `localhost:3000`，传一份 docx，看：
- 评分完成进入合议工作台
- ReviewProgress 显示"已合议 0/N"
- 每条 proposal 显示 ProposalCard
- "复评""下载"按钮 disabled 灰色
- 点"采纳 AI 版" 后状态变绿
- 全部合议后两个按钮亮起

**完成判定：** dev server 编译 + 真实评分 + 工作台 UI 渲染 + 解锁逻辑正确。

---

## Task 10: sessionStorage 持久化

**目的：** 实施 spec §3.5.6 + §7 备忘 #2（debounce 与清除竞态保护）。

**Files:**
- Create: `lib/sessionStore.ts`
- Modify: `components/ReviewWorkbench.tsx`

- [ ] **Step 10.1: 写 sessionStore.ts**

```ts
import type { ProposalReview } from "./types";

const KEY_PREFIX = "doc-scorer:reviews:";

export function reviewsKey(runId: string): string {
  return `${KEY_PREFIX}${runId}`;
}

/**
 * 把 reviews Map 序列化写入 sessionStorage（debounce）。
 * 写入前校验 currentRunId 仍是预期值——防"上传新文档清除旧 reviews"时
 * 在飞的 debounce timer 把旧值写到新 runId 的 key 上。
 */
export function makeReviewsWriter(getRunId: () => string | null) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastSavedRunId: string | null = null;

  return {
    save(runId: string, reviews: Map<number, ProposalReview>) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        // 写入前校验 runId 仍匹配
        if (getRunId() !== runId) {
          console.warn(`[sessionStore] runId 已变（${runId} → ${getRunId()}），跳过写入`);
          return;
        }
        try {
          const arr = Array.from(reviews.entries());
          sessionStorage.setItem(reviewsKey(runId), JSON.stringify(arr));
          lastSavedRunId = runId;
        } catch (e) {
          console.warn("[sessionStore] 写入失败：", e);
        }
      }, 300);
    },

    cancel() {
      if (timer) clearTimeout(timer);
      timer = null;
    },

    clear(runId: string) {
      this.cancel();
      try {
        sessionStorage.removeItem(reviewsKey(runId));
      } catch (e) {
        console.warn("[sessionStore] 清除失败：", e);
      }
    },

    load(runId: string): Map<number, ProposalReview> | null {
      try {
        const raw = sessionStorage.getItem(reviewsKey(runId));
        if (!raw) return null;
        const arr = JSON.parse(raw) as [number, ProposalReview][];
        return new Map(arr);
      } catch {
        return null;
      }
    },
  };
}
```

- [ ] **Step 10.2: 在 ReviewWorkbench 接入 sessionStore**

修改 ReviewWorkbench：

1. 顶部 import：
```ts
import { makeReviewsWriter } from "@/lib/sessionStore";
```

2. state 初始化时尝试 load 历史：
```ts
const [reviews, setReviews] = useState<Map<number, ProposalReview>>(() => {
  // 尝试从 sessionStorage 恢复
  if (runId) {
    const writerForLoad = makeReviewsWriter(() => runId);
    const saved = writerForLoad.load(runId);
    if (saved) return saved;
  }
  // 默认：所有 proposal 预填 pending
  const m = new Map<number, ProposalReview>();
  proposals.forEach((p) => m.set(p.seq, { seq: p.seq, status: "pending" }));
  return m;
});

const writerRef = useRef(makeReviewsWriter(() => runId));
```

3. 每次 reviews 变更后 debounce 写入：
```ts
useEffect(() => {
  if (runId) writerRef.current.save(runId, reviews);
}, [reviews, runId]);
```

4. 组件卸载或 runId 变化时 cancel：
```ts
useEffect(() => {
  return () => writerRef.current.cancel();
}, []);
```

- [ ] **Step 10.3: page.tsx 在 reset / 上传新文档时清除**

在 page.tsx 的 `reset` 和 `onSubmit`（上传新文档）函数中，调用 `sessionStore.clear(oldRunId)`：

```ts
import { makeReviewsWriter } from "@/lib/sessionStore";

const reset = () => {
  if (runId) {
    const w = makeReviewsWriter(() => runId);
    w.clear(runId);
  }
  setResult(null); setRunId(null); /* ... 现有逻辑 ... */
};

// onSubmit 里 setResult(null) 之前同样清旧 runId
```

- [ ] **Step 10.4: 写 sessionStore 单测**

Create `lib/sessionStore.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeReviewsWriter } from "./sessionStore";

// mock sessionStorage（Node 测试环境无 window）
const mockStorage = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => { store[k] = v; },
    removeItem: (k: string) => { delete store[k]; },
    _reset: () => { store = {}; },
  };
})();
(globalThis as any).sessionStorage = mockStorage;

describe("makeReviewsWriter", () => {
  beforeEach(() => {
    mockStorage._reset();
    vi.useFakeTimers();
  });

  it("debounce 后写入", () => {
    const w = makeReviewsWriter(() => "run-1");
    w.save("run-1", new Map([[1, { seq: 1, status: "accepted" }]]));
    expect(mockStorage.getItem("doc-scorer:reviews:run-1")).toBe(null);
    vi.advanceTimersByTime(300);
    const raw = mockStorage.getItem("doc-scorer:reviews:run-1");
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw!)).toEqual([[1, { seq: 1, status: "accepted" }]]);
  });

  it("runId 在 debounce 期间变化 → 跳过写入", () => {
    let currentRunId = "run-1";
    const w = makeReviewsWriter(() => currentRunId);
    w.save("run-1", new Map([[1, { seq: 1, status: "accepted" }]]));
    currentRunId = "run-2";  // 模拟"上传新文档"
    vi.advanceTimersByTime(300);
    expect(mockStorage.getItem("doc-scorer:reviews:run-1")).toBe(null);
  });

  it("clear 取消在飞的 timer", () => {
    const w = makeReviewsWriter(() => "run-1");
    w.save("run-1", new Map([[1, { seq: 1, status: "accepted" }]]));
    w.clear("run-1");
    vi.advanceTimersByTime(300);
    expect(mockStorage.getItem("doc-scorer:reviews:run-1")).toBe(null);
  });

  it("load 后能 round-trip", () => {
    const w = makeReviewsWriter(() => "run-1");
    const reviews = new Map([[2, { seq: 2, status: "edited" as const, finalContent: { name: "n", description: "d", reason: "r" } }]]);
    w.save("run-1", reviews);
    vi.advanceTimersByTime(300);
    const loaded = w.load("run-1");
    expect(loaded).not.toBeNull();
    expect(Array.from(loaded!.entries())).toEqual(Array.from(reviews.entries()));
  });
});
```

跑 `npm test`，4 个 case 全过。

- [ ] **Step 10.5: 联调验证**

Run: `npm run dev`
- 评分一份文档，合议几条
- 刷新页面 → 应恢复合议状态
- 点"评分新文档"→ 应清空合议
- 上传新文档 → 应清空旧合议

**完成判定：** 刷新后状态恢复；reset / 上传新文档清空旧状态；浏览器 Application 面板 sessionStorage 看 key 正确；vitest 全过。

---

## Task 11: 联调 + 验收

**目的：** 跑通 spec §5.2 验收清单。

- [ ] **Step 11.1: 跑 R2 A/B 测试**

用 Task 0 收集的 3 份 baseline 文档，在新架构上重跑：
```bash
# 对每份文档：上传 → 评分 → 记录 issues 数量、proposals 数量、漏报情况
```

写报告 `docs/poc-results/2026-05-01-1call-vs-3call.md`：
- 每份文档新旧 issues 数对比
- 新版漏报率（issues 漏报 / 总应报）
- 是否触发 §4 R2 回退条件（漏报率上升 ≥20%）

如果触发回退条件：**进 Task 12 实施 R2 缓解方案**。

- [ ] **Step 11.2: 跑 spec §5.2 完整验收清单**

逐条验：
- [ ] 上传中等复杂度 docx，单次 score 含 score + issues + proposals
- [ ] 至少 3 条 proposal description 含具体数字 / 字段名 / 规则值（grep 禁用词清单 0 命中）
- [ ] proposals[].seq 全部 ⊆ extraction.requirements[].seq
- [ ] 下载新 docx 是 Word 2007+ 真实文档
- [ ] grep 0 命中：OptimizePanel / OptimizeResult / optimize 端点
- [ ] runLog 正常工作，raw response 含 proposals
- [ ] 页面初始化 reviews 已预填 pending
- [ ] 未合议时 [复评][下载] disabled
- [ ] 全合议后按钮亮起
- [ ] 编辑模式取消恢复原状态
- [ ] 零 proposal 文档进度条文案 + 按钮立即解锁
- [ ] 刷新页面 sessionStorage 恢复合议
- [ ] 上传新文档清旧合议
- [ ] 同 docx 评分两次（temp=0 + seed=42 + cache）分差 ≤ 1
- [ ] 3 份测试文档至少 2 份合议+复评后分数不退步
- [ ] 3 份测试文档至少 2 份 proposal 经人工抽检判定为"实质改进"
- [ ] 中等复杂度文档不复评 ≤ 12K，复评 ≤ 18K
- [ ] PoC 通过时：第二次 score usage.cached_tokens > 3000
- [ ] R2 漏报率不超过基线 +20%

- [ ] **Step 11.3: 整体 token 实测**

挑一份中等文档，开 dev tools 监控 score / rescore 调用的 usage 字段，记录实测 token 数和 spec §3.2 表格做对比。如有显著超标，回到 SKILL.md 看哪里输出膨胀。

**完成判定：** §5.2 验收清单全过；A/B 测试报告落到 docs/poc-results/。

---

---

## Task 12（条件触发）：R2 回退到 score+rescore 两段式

**触发条件：** Task 11.1 A/B 测试显示新 1-call 架构漏报率 ≥ 旧 3-call 架构 +20%。

**目的：** 拆回 score（仅出 issues 不出 proposals）+ rescore（用编辑后 reqs 评分，不写 proposal）。proposals 改为 on-demand：用户点"应用所选"时调一个新的 /api/propose 端点单独生成。

**Files:**
- Modify: `.skills/presales-full-review/SKILL.md` — 删 Step 4.5（不再要求 score 输出 proposals）
- Create: `app/api/propose/route.ts` — 新端点：输入 (extraction, requirements, issues 子集) → 输出 proposals[]
- Create: `lib/proposePrompt.ts` — 改写专家 prompt（基本沿用之前 lib/optimizePrompt.ts 的逻辑）
- Modify: `app/page.tsx` + `components/ReviewWorkbench.tsx` — 在 score 后增加"应用建议"中间步骤

- [ ] **Step 12.1: SKILL.md 删 Step 4.5 + schema 删 proposals 字段**

把 Task 4 加的 Step 4.5 整段删除；把输出 schema 中的 `proposals` 数组删除；自检从 8 条回 7 条（删第 8 条）。

- [ ] **Step 12.2: 写 lib/proposePrompt.ts**

复用之前已删除的 `lib/optimizePrompt.ts` 的 `OPTIMIZE_SYSTEM_PROMPT` + `buildOptimizeUserMessage`（含禁敷衍措辞规则）。重命名为 `PROPOSE_SYSTEM_PROMPT` / `buildProposeUserMessage`。

- [ ] **Step 12.3: 写 app/api/propose/route.ts**

参考已删除的 `app/api/optimize/route.ts` 实现：接收 (extraction, requirements, issues)，调 AI 生成 proposals[]，返回 `{ proposals: RequirementProposal[] }`。也走 sanitizeProposals 校验。

- [ ] **Step 12.4: 改 ReviewWorkbench：score 后用户选 issues → 调 propose**

在 ReviewWorkbench 加一个"在前面"阶段：用户先看 issues 列表（带 checkbox 默认全选），点"生成改写建议"调 /api/propose，拿回 proposals[] 后再进合议工作台。

UI 流程变成：
```
score 完成 → 显示 issues 选择面板 → 用户勾选 → /api/propose → 进合议工作台
```

- [ ] **Step 12.5: 联调 + 重跑验收**

跑 spec §5.2 验收（除 token 帐本外其他指标）；token 实测会回到接近旧 3-call 架构（22K）。

**完成判定：** 漏报率回到旧架构水平；token 帐本接受退化。

---

## Risk Notes

- **R2 回退**：如果 Task 11 A/B 测显示 1-call 漏报率 > 旧架构 +20%，触发 R2 缓解：拆回 score（仅出 issues）+ rescore（用编辑后的 reqs 评分；不写 proposal），proposals 改为单独 endpoint 按需求调用。这会让 token 帐本回到接近 22K，但保住召回率。
- **PoC 失败**：如果 Task 0 PoC 显示 Moonshot 不支持 cache_control，跳过 Task 5.3 / Task 6.1，token 实测会比 spec 高 20-30%（cache 一栏作废），但仍比旧架构 22K 省。
- **时间投入估算**：Task 0 半天 / Task 1-3 各 1 小时 / Task 4 半天（SKILL.md 改+测） / Task 5-6 各 1 小时 / Task 7-8 各 2 小时 / Task 9 半天（最大头） / Task 10 1 小时 / Task 11 半天。合计约 3-4 个工日。

---

## Acceptance Summary

实施完毕的项目应满足：
1. 用户上传 docx → 单次 AI 调用拿到 score + issues + 改写 proposals
2. 合议工作台是主页面，不再有弹层 OptimizePanel
3. 所有 proposal 必须经过 accept/edit/reject 三选一才能复评/下载
4. 中等文档典型 token：不复评 ≤ 12K，复评 ≤ 18K（命中 cache 后 -20% 左右）
5. 同 docx 反复评分得分相差 ≤ 1（temp=0 + seed=42）
6. 删除：OptimizePanel.tsx / api/optimize / lib/scoreCore.ts / lib/optimizePrompt.ts
7. 新增：lib/resolveFinal.ts（带单测） / lib/sessionStore.ts / components/ProposalCard.tsx / components/ReviewProgress.tsx / components/ReviewWorkbench.tsx / vitest.config.ts
8. SKILL.md 含 Step 4.5 + 8 条自检 + schema 含 proposals
