# 知识库 Phase A · 设计

**日期**：2026-05-04
**作者**：opus 主会话（与产品经理对齐）
**状态**：等待产品经理 review → 进入 writing-plans

---

## 1. 背景与目标

### 1.1 产品定位转变

doc-scorer 从单一**"需求质检工具"**扩展为**"需求 + 方案 双门审查 + 历史复用平台"**。

| | 现有（已上线） | 新增 |
|---|---|---|
| **门 1：需求质检** | D1~D10 检测，找需求文档本身的问题 | — |
| **门 2：方案审查 + 知识复用** | — | 方案是否合理 / 是否复用标准模块 / 历史相似项目怎么做的 |

核心是积累**项目方案知识库**（历史需求 + 历史方案的档案袋），以及由此**反向归纳**出的**标准系统**（被反复复用的方案片段升级为"标准模块"）。

### 1.2 Phase A 的边界

Phase A **只做骨架**，让产品经理（PM）能**马上手动累积案例**。这是后面 B/C/D 所有 AI 功能的训练数据基础。

Phase A 不做：
- ❌ 相似检索（embedding / pgvector）→ Phase B
- ❌ 方案模式提炼（聚类）→ Phase C
- ❌ 需求要素结构化拆解 → Phase D
- ❌ 报告页"历史相似方案" tab → Phase B
- ❌ 方案审查页（左需求 / 右方案 + 色块标注）→ Phase D
- ❌ admin 待办收件箱（要等案例数据攒起来才有意义）→ Phase B

Phase A 只做：
- ✅ 数据模型（Solution / ProjectCase 表 + Case 状态机最小集）
- ✅ 业务端自动归档：需求 lint 通过（high_count === 0）→ 自动建 ProjectCase（draft 态）+ 弹"上传配套方案"入口
- ✅ admin 项目案例库（列表 + 详情 + 手动新建 + 编辑 + outcome 复盘）
- ✅ 业务端：用户的"我的历史"加 case 状态徽标

### 1.3 成功判据

- PM 能在 admin 里手动建一个 case（无需走业务端上传流程），录入需求 + 方案 + 客户 + outcome
- PM 能在 admin 里看所有 case 列表，按 outcome / 时间筛选
- 售前上传需求、lint 通过 → 在业务端的"我的历史"里那条 run 自动带上"已归档为 case #XXX" 状态
- 业务端可以补传配套方案 docx → solution 关联到这个 case
- ≥ 2 周后 case 数量突破 30 → 触发 Phase B 启动

---

## 2. 数据模型

### 2.1 新增表

#### Solution（方案文档）

```prisma
model Solution {
  id           String        @id @default(cuid())
  user_id      String        // 谁上传 / 谁创建（manual case 时是 PM）
  file_id      String?       // 关联到 UploadedFile（业务端上传方案 docx 时填）
  title        String        // 方案标题（manual 时手填，paired 时取自文件名）
  body         String?       // 纯文本方案内容（manual 模式直接贴文本时用）
  source       SolutionSource @default(paired)  // paired | manual
  created_at   DateTime      @default(now())
  updated_at   DateTime      @updatedAt

  user      User          @relation(fields: [user_id], references: [id])
  file      UploadedFile? @relation(fields: [file_id], references: [id])
  case      ProjectCase?  // 1:1 反向（每个 Solution 最多绑一个 case）
}

enum SolutionSource {
  paired   // 跟某个需求 run 绑定上传的方案 docx
  manual   // PM 在 admin 手动创建（贴文本，无 file）
}
```

**说明**：
- `file_id` 可空：manual case 直接贴方案文本时不需要文件
- `body` 可空：paired 模式靠 `file_id` 拿原文，不预先抽文本（Phase B 加 embedding 时再抽）
- 跟 `UploadedFile` 复用（不为方案另起表，方案 docx 也走原有上传管线，只是 mime 标签不同）

#### ProjectCase（项目案例）

```prisma
model ProjectCase {
  id                  String       @id @default(cuid())
  requirement_run_id  String?      @unique  // 关联到一个完成的 DetectionRun（业务端自动归档时填）
  solution_id         String?      @unique  // 关联到 Solution（可后补）
  manual_requirement  String?      // manual case 时直接贴的需求文本（无 run 时用）
  client_name         String?      // 客户名（非必填）
  industry_tag        String?      // 行业标签（非必填，下拉选）
  title               String       // case 显示标题（必填，从需求或方案推断默认值）
  outcome             CaseOutcome  @default(draft)  // draft | standard | custom | failed
  outcome_note        String?      // PM 复盘备注
  reviewer_id         String?      // 谁标的 outcome
  source              CaseSource   @default(auto)   // auto | manual
  created_at          DateTime     @default(now())
  updated_at          DateTime     @updatedAt

  requirement_run DetectionRun? @relation(fields: [requirement_run_id], references: [id])
  solution        Solution?     @relation(fields: [solution_id], references: [id])
  reviewer        User?         @relation(fields: [reviewer_id], references: [id])

  @@index([outcome])
  @@index([client_name])
  @@index([created_at])
}

enum CaseOutcome {
  draft     // 刚归档，PM 还没复盘（默认）
  standard  // 用了标准模块，方案合理
  custom    // 大量定制，未走标准
  failed    // 失败/被否
}

enum CaseSource {
  auto    // 业务端 lint 通过自动归档
  manual  // PM 在 admin 手动新建
}
```

**说明**：
- `requirement_run_id` / `solution_id` 都可空，组合表达 4 种状态：
  - `(run, sol)` 都有 → 完整 case（理想态）
  - `(run, null)` → 需求已归档，方案待补
  - `(null, sol)` → 罕见，先有方案后补需求
  - `(null, null)` 不允许 → 至少有 `manual_requirement` 或 `requirement_run_id` 之一（DB 层用 check constraint，应用层先 enforce）
- `manual_requirement` 是 manual case 不挂任何 run 时存需求文本（PM 直接贴）
- `outcome=draft` 表示"还没复盘"，sidebar / 收件箱里这是"待审"
- `source=auto` vs `manual` 是为了将来统计"有多少是从售前自然流入 vs PM 手补"

### 2.2 现有表的最小改动

不动现有表。所有关联通过外键挂在新表上。

### 2.3 Migration 名称

`add_knowledge_base_phase_a` —— 加两张表 + 2 个 enum + 必要外键。

---

## 3. API 表面

### 3.1 业务端

| Method | Path | 用途 | Auth |
|---|---|---|---|
| `POST` | `/api/runs/:runId/attach-solution` | 上传方案 docx 并关联到指定 run（如果 run 还没 case 就一并建 case；有 case 就 attach） | run owner |
| `GET` | `/api/cases/mine` | 我的 case 列表（业务端历史增强用） | 登录 |

**`attach-solution` 行为**：
1. 校验 runId 属于当前用户、status = completed
2. 复用现有 `/api/upload` 逻辑写盘 + 建 UploadedFile
3. 创建 Solution（source=paired, file_id, user_id=当前用户）
4. 如果该 run 已有 ProjectCase → update solution_id；否则建一个新 case（source=auto, draft, title=run 文件名）
5. 返回 `{ caseId, solutionId }`

### 3.2 Admin 端

| Method | Path | 用途 |
|---|---|---|
| `GET` | `/api/admin/cases` | 列表（query: outcome / industry / hasSolution / search / page） |
| `GET` | `/api/admin/cases/:id` | 详情（含 run report + solution 文本/链接） |
| `POST` | `/api/admin/cases` | 手动新建 case（body: title, manual_requirement?, client_name?, industry_tag?, solution_text?） |
| `PATCH` | `/api/admin/cases/:id` | 编辑 metadata + 更新 outcome / outcome_note |
| `POST` | `/api/admin/cases/:id/attach-solution` | admin 给已存在 case 补方案（PM 视角） |
| `DELETE` | `/api/admin/cases/:id` | 软删除（先 hard delete，Phase A 不做软删） |

**字段校验（zod）**：
- title 必填，1~120 字
- 至少有 `requirement_run_id` 或 `manual_requirement` 之一
- outcome ∈ enum
- industry_tag 自由文本（不限枚举，Phase A 让 PM 自由打标，后期再统一）

### 3.3 Pipeline Hook（核心改动）

`lib/platform/detectionWorker.ts` 在 Step 8（status → completed）后加 Step 9：

```ts
// Step 9: lint 通过自动归档为 ProjectCase（Phase A）
const PASS_THRESHOLD_HIGH = 0;  // 配置项: 高严重度 issues 数 ≤ 此阈值即视为 lint 通过
if ((report.meta.severity_counts.high ?? 0) <= PASS_THRESHOLD_HIGH) {
  await db.projectCase.create({
    data: {
      requirement_run_id: job.runId,
      title: file.filename.replace(/\.docx?$/i, ""),
      source: "auto",
      outcome: "draft",
    },
  }).catch((e) => {
    // 不阻断主流程：归档失败只 warn
    console.warn(`[case-archive] failed for run=${job.runId}:`, e);
  });
}
```

**说明**：
- 阈值常量先硬编码在 worker，Phase B 再做"按用户/全局可配置"
- 归档失败不影响 run 完成态（PM 后续可在 admin 手动补建）
- `requirement_run_id` 是 `@unique`，重跑同一份文件不会建多个 case（用 upsert 在 Phase B 加，Phase A 第二次跑直接被 unique constraint 顶住，case 维持指向第一次的 run）

⚠️ **决策点 P-1**：第二次跑同一个文件时，case 应该跟旧 run 还是新 run？
- 选 A（spec 默认）：跟旧 run，新 run 不归档（unique 顶住）。简单。
- 选 B：每次重跑都新建 case，PM 在 admin 看到"同一文件 2 个 case"。
- 选 C：旧 case 升级为新 run（update requirement_run_id）。
- → **建议 A**，因为重跑通常是 detector 调优场景，不是新案例

---

## 4. UI 变更

### 4.1 业务端

#### 报告页（`app/detect/[id]/`）

报告页底部加一段 **"📎 配套方案"**：
- 如果 case 已有 solution → 显示"已挂方案：xxx.docx · [查看]"
- 如果 case 无 solution → 显示一个 dropzone："拖入或点击上传配套方案文档（docx，可选）"
- 如果还没归档（high_count > 0）→ 显示"修复需求 issues 后将自动归档为案例"

#### 我的历史（`app/history/`）

每条 run 行右侧加一个 chip：
- `📁 已归档`（已建 case）
- `📁 已归档 + 📎 配套方案`（case 已挂 solution）
- 灰色 `—`（未归档，high_count > 0）

#### 上传页（`app/page.tsx` Dropzone）

不改，维持只上传需求文档。配套方案在报告页补传。

### 4.2 Admin 端

#### 一级导航

`AdminSidebar` 在「运营」组之上插入新组「**知识库**」（Phase A 只放一项；Phase B/C 再扩展）：

```
─ 概览
─ ─── 知识库 ───
─ 📁 项目案例库       ← Phase A
─ 🧱 标准系统         ← 占位禁用 (Phase C)
─ ─── 运营 ───
─ 用户
─ 运行日志
─ ...
```

#### 项目案例库列表 `app/admin/cases/page.tsx`

布局：
- TopBar 沿用 AdminTopBar
- 左：筛选栏（outcome 多选 / industry / hasSolution / 时间区间 / search 框）
- 右上："+ 手动新建"按钮
- 主体：表格，列 = `[标题, 客户, 行业, outcome chip, 创建时间, run/solution icons, 复盘者]`
- 行点击 → 详情页

outcome chip 配色：
- `draft` 灰
- `standard` 绿
- `custom` 橙
- `failed` 红

#### 案例详情 `app/admin/cases/[id]/page.tsx`

两栏布局：
- 左 60%：需求展示（如有 `requirement_run_id` → 嵌入 ReportView 简化版；否则展示 `manual_requirement` 纯文本）
- 右 40%：方案展示（solution 文本 / 文件链接 / 空态 + 上传按钮）
- 顶部：title + 客户 + 行业 + outcome chip
- 底部：复盘表单（outcome 单选 + outcome_note textarea）

#### 手动新建 modal `components/admin/CaseCreateModal.tsx`

字段：
- title（必填）
- 关联 run：可选，下拉搜 completed run
- manual_requirement：当不关联 run 时显示的 textarea
- 方案：tab 切换"贴文本" / "上传 docx"
- 客户 / 行业（非必填）

---

## 5. Migration 与发布

1. `prisma migrate dev --name add_knowledge_base_phase_a` 生成 SQL
2. seed 不动（Phase A 不预置 case 数据；PM 手动建 + 业务端自动归档攒）
3. 发布顺序：
   1. migrate（先建表，没 case 不影响现有功能）
   2. 部署后端（attach-solution + cases CRUD API）
   3. 部署前端（admin 案例库页 + 业务端报告页方案上传 + 历史 chip）
4. 回滚：删两张表的 migration 反向 SQL

---

## 6. 测试策略

### 6.1 单元测试
- `prisma/cases.test.ts` —— 4 种关联组合的建/改/删 happy path
- `lib/platform/detectionWorker.test.ts` —— 加一个 case："high=0 完成 → 自动建 case，draft 态"
- `lib/platform/detectionWorker.test.ts` —— 加一个 case："high>0 完成 → 不建 case"
- `app/api/admin/cases/route.test.ts` —— zod 校验 + 至少一个需求源校验

### 6.2 端到端
- 手动：业务端上传一份"过得了 lint 的"docx → 报告页看到"已归档" → admin/cases 列表能看到 → 详情页能改 outcome
- 手动：admin 直接新建 case（不走业务端） → 列表能看到

---

## 7. 风险与权衡

| 风险 | 影响 | 缓解 |
|---|---|---|
| 售前上传方案文档但其实是垃圾文档 | case 数据噪声 | Phase A 不拦，PM 在 admin 看 outcome 时打 `failed` 标 |
| `high_count===0` 阈值太严，大部分 run 都进不来 | 自动归档没东西 | 上线后观察 1 周，必要时改阈值（也可让 mid_count 也参与） |
| PM 嫌"复盘 outcome"操作太麻烦，全留 draft | outcome 数据没价值 | Phase B 收件箱设计时把 draft case 列到首页突出位置 |
| 重跑 run 时 case 跟旧 run 不动（决策 A）会让 PM 困惑 | 体验小坑 | 详情页明示"此案例基于 run #ABC，新 run #XYZ 未关联" |
| `manual_requirement` 文本可能很长 | 数据库膨胀 | 不限长度，Postgres TEXT 列即可；Phase B 时考虑挪到 R2/S3 |

---

## 8. 决策（已与 PM 确认 2026-05-04）

| ID | 问题 | 决定 |
|---|---|---|
| P-1 | 重跑同一文件时 case 跟旧 run 还是新 run？ | **A：跟旧 run，新 run 不重复建 case（unique 顶住）** |
| P-2 | "lint 通过"判据 | **`high_count === 0`** |
| P-3 | 业务端"上传配套方案"是必须的吗？ | **否（可后补，永不补也行）** |
| P-4 | admin 删除 case 是软删还是硬删？ | **硬删（Phase A 求简）** |
| P-5 | manual case 的方案数据怎么贴 | **textarea 贴文本（不支持上传 docx）** |

---

## 9. 接下来

PM review 本 spec → 确认 / 调整不确定点 → 进入 writing-plans skill 拆任务清单 → 实施。
