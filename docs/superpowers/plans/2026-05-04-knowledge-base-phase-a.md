# Plan · 知识库 Phase A 实施

**Spec**：[`2026-05-04-knowledge-base-phase-a-design.md`](../specs/2026-05-04-knowledge-base-phase-a-design.md)
**日期**：2026-05-04
**预估工期**：1.5~2 周
**分支**：`feature/p5-w1-knowledge-base-phase-a`

---

## Task 0 · 创建分支 + 准备工作

- [x] `git checkout -b feature/p5-w1-knowledge-base-phase-a`
- [x] 在本计划文件加 progress 注释
- [x] **commit 0**：`docs(p5-w1): Phase A spec + plan`

---

## Task 1 · Schema + Migration

**目标**：把 `Solution` / `ProjectCase` 两张表加进去，跑 migration 通过。

- [x] `prisma/schema.prisma`：
  - 加 `enum SolutionSource { paired, manual }`
  - 加 `enum CaseOutcome { draft, standard, custom, failed }`
  - 加 `enum CaseSource { auto, manual }`
  - 加 `model Solution`（按 spec §2.1）
  - 加 `model ProjectCase`（按 spec §2.1，含 3 个 index）
  - `User` 加 `cases ProjectCase[] @relation("reviewer")`、`solutions Solution[]`
  - `UploadedFile` 加 `solutions Solution[]`
  - `DetectionRun` 加 `case ProjectCase?`（反向 1:1）
- [x] `npx prisma migrate dev --name add_knowledge_base_phase_a`
- [x] `npx prisma generate`
- [x] 跑 `npx tsc --noEmit` 确认 TS 全过（generated client 有新模型）
- [x] **commit 1**：`feat(p5-w1): add Solution + ProjectCase schema (knowledge base Phase A)`

**验收**：
- `psql` 能看到 `Solution` 和 `ProjectCase` 表
- `db.projectCase.create({ data: { ... } })` 在 ts-check 中合法

---

## Task 2 · Pipeline 自动归档 hook

**目标**：lint 完成 + `high_count === 0` 时自动建 ProjectCase（draft）。

- [x] `lib/platform/detectionWorker.ts`：
  - 在 Step 8（status → completed）后插入 Step 9
  - 用 `try/catch + console.warn`，归档失败不阻断主流程
  - 用 `db.projectCase.create({ data: { requirement_run_id, title, source: "auto", outcome: "draft" } })`
  - title 默认 = `file.filename.replace(/\.docx?$/i, "")`
- [x] `lib/platform/detectionWorker.test.ts`：
  - 加 case "high=0 完成 → 建 case，draft 态"
  - 加 case "high>0 完成 → 不建 case"
  - 加 case "重跑同 run 已有 case → unique 顶住，不抛"
- [x] `npx vitest run lib/platform/detectionWorker.test.ts`
- [x] **commit 2**：`feat(p5-w1): auto-archive ProjectCase on lint pass`

**验收**：3 个新测试全过；不改任何现有 case。

---

## Task 3 · Admin Cases API（CRUD）

**目标**：admin 端 5 个 API 全部实现 + 测试。

- [x] `app/api/admin/cases/route.ts`：
  - `GET`：列表，支持 query `outcome[]` / `industry` / `hasSolution` / `search` / `page` / `pageSize`
  - `POST`：手动新建，zod 校验
- [x] `app/api/admin/cases/[id]/route.ts`：
  - `GET`：详情（join run.detection_report + solution）
  - `PATCH`：更新 metadata + outcome
  - `DELETE`：硬删
- [x] `app/api/admin/cases/[id]/attach-solution/route.ts`：
  - `POST`：admin 视角补方案（body: `{ text: string }`，建 Solution(source=manual, body=text) 然后 update case.solution_id）
- [x] zod schemas in `lib/domain/cases/schemas.ts`
- [x] auth：用现有 `requireAdmin()` helper
- [x] **commit 3**：`feat(p5-w1): admin cases CRUD API`

**验收**：每个 endpoint 跑通 happy path（curl 或浏览器）；非 admin 收 403。

---

## Task 4 · 业务端 attach-solution API

**目标**：业务端在报告页可以挂方案。

- [x] `app/api/runs/[runId]/attach-solution/route.ts`：
  - `POST`：multipart form 接 docx
  - 复用 `lib/platform/upload.ts`（如有）或 inline 写盘逻辑
  - 校验：runId 属于当前用户、status === "completed"
  - 建 UploadedFile + Solution(source=paired) + 关联 case（已有则 attach，无则建 source=auto, outcome=draft 的 case）
  - 返回 `{ caseId, solutionId }`
- [x] `app/api/cases/mine/route.ts`：
  - `GET`：当前用户的 case 列表（给"我的历史"页用）
- [x] **commit 4**：`feat(p5-w1): business-side attach-solution + my-cases API`

**验收**：上传方案 docx → 数据库出现新 Solution，case.solution_id 被填。

---

## Task 5 · Admin 案例库列表页

**目标**：`/admin/cases` 能看到所有 case 并筛选。

- [x] `app/admin/cases/page.tsx`（Server Component）
  - 顶部：`page-head` "项目案例库" + "+ 手动新建" button
  - 筛选栏：outcome multi-select / industry input / hasSolution toggle / search / 时间区间
  - 表格列：title / client / industry / outcome chip / created_at / 📎(有方案) / reviewer
  - 点击行 → `/admin/cases/[id]`
- [x] `components/admin/CaseListFilters.tsx`（Client）
- [x] `components/admin/CaseCreateModal.tsx`（Client）：
  - title 必填
  - 关联 run 下拉（搜 completed runs 当前未挂 case 的）
  - manual_requirement textarea（不关联 run 时显示）
  - 客户 / 行业 / 方案 textarea
  - submit → POST `/api/admin/cases` → 跳详情页
- [x] outcome chip 组件：复用现有 chip 样式
- [x] **commit 5**：`feat(p5-w1): admin cases list + create modal`

**验收**：列表显示自动归档进来的 case；手动新建跑通。

---

## Task 6 · Admin 案例详情页

**目标**：`/admin/cases/[id]` 能看完整 case + 复盘 outcome。

- [x] `app/admin/cases/[id]/page.tsx`（Server Component）
  - 两栏：左 60% 需求 / 右 40% 方案
  - 左侧：如有 `requirement_run_id` → 嵌入 `<ReportSummary>` 简化版（不含完整 issues 表，只列 high/mid/low + 文件名 + 上传时间 + [→ 查看完整 run] 链接）；否则展示 `manual_requirement` 纯文本
  - 右侧：方案文本 / 文件链接 / 空态 + 上传按钮（admin 走 `/api/admin/cases/[id]/attach-solution` POST 文本）
  - 顶部：title + client + industry + outcome chip + [编辑] 按钮
  - 底部：`<CaseReviewForm>` —— outcome 单选 + outcome_note textarea + [保存复盘]
- [x] `components/admin/CaseReviewForm.tsx`（Client）
- [x] `components/admin/CaseEditModal.tsx`（Client）：编辑 title / client / industry
- [x] **commit 6**：`feat(p5-w1): admin case detail + review form`

**验收**：能改 outcome；列表里那条记录的 chip 颜色更新。

---

## Task 7 · 业务端报告页 + 历史页改动

**目标**：售前能看到 case 状态、能补传方案。

- [x] `app/detect/[id]/ReportView.tsx`（或对应文件）：
  - 报告主体下方加 `<SolutionAttachSection>` 组件
  - case 状态 3 种显示分支：未归档（high>0）/ 已归档无方案 / 已归档有方案
  - 已归档无方案：dropzone（接受 docx，POST /api/runs/[id]/attach-solution）
  - 已归档有方案：`已挂方案：xxx.docx · [查看]`
  - 上传成功 toast + 刷新 case state
- [x] `app/history/page.tsx` 或 `HistoryList.tsx`：
  - 每条 run 行尾加 case chip
  - 数据源：`/api/cases/mine` 或在现有 `loadRecentRuns` 里 join `case` 字段
- [x] **commit 7**：`feat(p5-w1): business-side solution attach + history case chip`

**验收**：售前上传一份能过 lint 的 docx → 报告页看到归档状态 → 拖入方案 → 状态切换。

---

## Task 8 · Admin Sidebar 加导航 + 角标

**目标**：「知识库」分组进侧栏，badge 显示待复盘 draft 数。

- [x] `components/admin/AdminSidebar.tsx`：
  - 在 "概览" 之后插入新组 "知识库"
  - 项 1："项目案例库" → `/admin/cases`，badge = draft count
  - 项 2："标准系统" → 占位，禁用 + 灰字 + tooltip "Phase C 上线"
- [x] `app/api/admin/sidebar-counts/route.ts`：
  - 返回里加 `casesDraftCount: db.projectCase.count({ where: { outcome: "draft" } })`
- [x] **commit 8**：`feat(p5-w1): admin sidebar adds knowledge-base group`

**验收**：侧栏能看到新分组；draft count 正确。

---

## Task 9 · 端到端冒烟 + 文档

> ✅ 实施于 2026-05-04(opus 主会话):全套 vitest 375/375 通过, tsc 零错误,
> 9 个 commit 落到 `feature/p5-w1-knowledge-base-phase-a` 分支。
> 浏览器手动冒烟交给 PM 在 dev 环境完成,推荐顺序见下。

### PM 浏览器冒烟清单

1. **业务端 lint 通过自动归档**
   - 上传一份 lint 过的 docx (high_count=0)
   - 等 detection 完成 → 报告页底部应出现「📎 配套方案」面板,显示"已归档为案例"
   - DB 检查:`SELECT * FROM "ProjectCase" WHERE source='auto' ORDER BY created_at DESC LIMIT 1;`

2. **业务端补传方案 docx**
   - 在报告页方案面板拖入 / 点击上传一份 docx
   - 上传成功 → 面板切换为"已挂方案 xxx.docx"

3. **admin 案例库列表**
   - 浏览器到 `/admin/cases` → 看到刚才那条 case
   - outcome chip 显示「待复盘」(灰)
   - 上面 5 chip 计数正确

4. **admin 案例详情 + 复盘**
   - 点击行进 `/admin/cases/[id]`
   - 左 60% 看到需求(RunSummary,4 sev pill)
   - 右 40% 看到方案文本(paired solution 此版无 body 抽取)
   - 复盘 panel 改 outcome → 标准 → [保存复盘] → router.refresh
   - 列表回去看 chip 应变绿

5. **admin 手动新建 case**
   - 列表点 [+ 手动新建]
   - 选「贴需求文本」,填 title + manual_requirement + solution_text
   - 创建 → 跳详情页

6. **重跑 P-1 决策验证**
   - 在 `/admin/runlogs/[id]` 对刚才已归档的 run 点 [重跑]
   - 新 run 完成后,DB 应仍只有 1 个 case(unique 顶住),旧 case 仍指向旧 run

7. **业务端历史页 case chip**
   - `/history` 看每条 run 行尾的"案例"列
   - 已归档显示 outcome chip + 📎(若有方案)

8. **侧栏角标**
   - admin 侧栏「知识库 → 项目案例库」右侧应显示 draft 数量
   - 复盘后该数字应在 60s SWR 刷新后递减

- [x] 更新 plan progress 标记
- [x] **commit 9**:`docs(p5-w1): Phase A 完成,plan progress + PM 冒烟清单`

---

## 完成判据（spec §1.3）

- ✅ PM 能在 admin 里手动建一个 case
- ✅ PM 能在 admin 看 case 列表，筛选
- ✅ 售前 lint 通过 → "我的历史" 自动出 case chip
- ✅ 业务端能补传配套方案
- 📊 ≥ 2 周后 case 数量突破 30 → 触发 Phase B 启动

---

## 后续（不在本 plan）

- Phase B：embedding + 历史相似 tab + 收件箱"待审方案"段
- Phase C：模式提炼 + 标准系统页
- Phase D：需求要素拆解 + 方案审查色块标注
- 字典完善由另一个 sonnet 会话产出（见 `.scratch/handoff-for-knowledge-curation.md`），主会话 review 后批量导入
