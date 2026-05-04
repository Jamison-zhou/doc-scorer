# Plan · 知识库 Phase A 实施

**Spec**：[`2026-05-04-knowledge-base-phase-a-design.md`](../specs/2026-05-04-knowledge-base-phase-a-design.md)
**日期**：2026-05-04
**预估工期**：1.5~2 周
**分支**：`feature/p5-w1-knowledge-base-phase-a`

---

## Task 0 · 创建分支 + 准备工作

- [ ] `git checkout -b feature/p5-w1-knowledge-base-phase-a`
- [ ] 在本计划文件加 progress 注释
- [ ] **commit 0**：`docs(p5-w1): Phase A spec + plan`

---

## Task 1 · Schema + Migration

**目标**：把 `Solution` / `ProjectCase` 两张表加进去，跑 migration 通过。

- [ ] `prisma/schema.prisma`：
  - 加 `enum SolutionSource { paired, manual }`
  - 加 `enum CaseOutcome { draft, standard, custom, failed }`
  - 加 `enum CaseSource { auto, manual }`
  - 加 `model Solution`（按 spec §2.1）
  - 加 `model ProjectCase`（按 spec §2.1，含 3 个 index）
  - `User` 加 `cases ProjectCase[] @relation("reviewer")`、`solutions Solution[]`
  - `UploadedFile` 加 `solutions Solution[]`
  - `DetectionRun` 加 `case ProjectCase?`（反向 1:1）
- [ ] `npx prisma migrate dev --name add_knowledge_base_phase_a`
- [ ] `npx prisma generate`
- [ ] 跑 `npx tsc --noEmit` 确认 TS 全过（generated client 有新模型）
- [ ] **commit 1**：`feat(p5-w1): add Solution + ProjectCase schema (knowledge base Phase A)`

**验收**：
- `psql` 能看到 `Solution` 和 `ProjectCase` 表
- `db.projectCase.create({ data: { ... } })` 在 ts-check 中合法

---

## Task 2 · Pipeline 自动归档 hook

**目标**：lint 完成 + `high_count === 0` 时自动建 ProjectCase（draft）。

- [ ] `lib/platform/detectionWorker.ts`：
  - 在 Step 8（status → completed）后插入 Step 9
  - 用 `try/catch + console.warn`，归档失败不阻断主流程
  - 用 `db.projectCase.create({ data: { requirement_run_id, title, source: "auto", outcome: "draft" } })`
  - title 默认 = `file.filename.replace(/\.docx?$/i, "")`
- [ ] `lib/platform/detectionWorker.test.ts`：
  - 加 case "high=0 完成 → 建 case，draft 态"
  - 加 case "high>0 完成 → 不建 case"
  - 加 case "重跑同 run 已有 case → unique 顶住，不抛"
- [ ] `npx vitest run lib/platform/detectionWorker.test.ts`
- [ ] **commit 2**：`feat(p5-w1): auto-archive ProjectCase on lint pass`

**验收**：3 个新测试全过；不改任何现有 case。

---

## Task 3 · Admin Cases API（CRUD）

**目标**：admin 端 5 个 API 全部实现 + 测试。

- [ ] `app/api/admin/cases/route.ts`：
  - `GET`：列表，支持 query `outcome[]` / `industry` / `hasSolution` / `search` / `page` / `pageSize`
  - `POST`：手动新建，zod 校验
- [ ] `app/api/admin/cases/[id]/route.ts`：
  - `GET`：详情（join run.detection_report + solution）
  - `PATCH`：更新 metadata + outcome
  - `DELETE`：硬删
- [ ] `app/api/admin/cases/[id]/attach-solution/route.ts`：
  - `POST`：admin 视角补方案（body: `{ text: string }`，建 Solution(source=manual, body=text) 然后 update case.solution_id）
- [ ] zod schemas in `lib/domain/cases/schemas.ts`
- [ ] auth：用现有 `requireAdmin()` helper
- [ ] **commit 3**：`feat(p5-w1): admin cases CRUD API`

**验收**：每个 endpoint 跑通 happy path（curl 或浏览器）；非 admin 收 403。

---

## Task 4 · 业务端 attach-solution API

**目标**：业务端在报告页可以挂方案。

- [ ] `app/api/runs/[runId]/attach-solution/route.ts`：
  - `POST`：multipart form 接 docx
  - 复用 `lib/platform/upload.ts`（如有）或 inline 写盘逻辑
  - 校验：runId 属于当前用户、status === "completed"
  - 建 UploadedFile + Solution(source=paired) + 关联 case（已有则 attach，无则建 source=auto, outcome=draft 的 case）
  - 返回 `{ caseId, solutionId }`
- [ ] `app/api/cases/mine/route.ts`：
  - `GET`：当前用户的 case 列表（给"我的历史"页用）
- [ ] **commit 4**：`feat(p5-w1): business-side attach-solution + my-cases API`

**验收**：上传方案 docx → 数据库出现新 Solution，case.solution_id 被填。

---

## Task 5 · Admin 案例库列表页

**目标**：`/admin/cases` 能看到所有 case 并筛选。

- [ ] `app/admin/cases/page.tsx`（Server Component）
  - 顶部：`page-head` "项目案例库" + "+ 手动新建" button
  - 筛选栏：outcome multi-select / industry input / hasSolution toggle / search / 时间区间
  - 表格列：title / client / industry / outcome chip / created_at / 📎(有方案) / reviewer
  - 点击行 → `/admin/cases/[id]`
- [ ] `components/admin/CaseListFilters.tsx`（Client）
- [ ] `components/admin/CaseCreateModal.tsx`（Client）：
  - title 必填
  - 关联 run 下拉（搜 completed runs 当前未挂 case 的）
  - manual_requirement textarea（不关联 run 时显示）
  - 客户 / 行业 / 方案 textarea
  - submit → POST `/api/admin/cases` → 跳详情页
- [ ] outcome chip 组件：复用现有 chip 样式
- [ ] **commit 5**：`feat(p5-w1): admin cases list + create modal`

**验收**：列表显示自动归档进来的 case；手动新建跑通。

---

## Task 6 · Admin 案例详情页

**目标**：`/admin/cases/[id]` 能看完整 case + 复盘 outcome。

- [ ] `app/admin/cases/[id]/page.tsx`（Server Component）
  - 两栏：左 60% 需求 / 右 40% 方案
  - 左侧：如有 `requirement_run_id` → 嵌入 `<ReportSummary>` 简化版（不含完整 issues 表，只列 high/mid/low + 文件名 + 上传时间 + [→ 查看完整 run] 链接）；否则展示 `manual_requirement` 纯文本
  - 右侧：方案文本 / 文件链接 / 空态 + 上传按钮（admin 走 `/api/admin/cases/[id]/attach-solution` POST 文本）
  - 顶部：title + client + industry + outcome chip + [编辑] 按钮
  - 底部：`<CaseReviewForm>` —— outcome 单选 + outcome_note textarea + [保存复盘]
- [ ] `components/admin/CaseReviewForm.tsx`（Client）
- [ ] `components/admin/CaseEditModal.tsx`（Client）：编辑 title / client / industry
- [ ] **commit 6**：`feat(p5-w1): admin case detail + review form`

**验收**：能改 outcome；列表里那条记录的 chip 颜色更新。

---

## Task 7 · 业务端报告页 + 历史页改动

**目标**：售前能看到 case 状态、能补传方案。

- [ ] `app/detect/[id]/ReportView.tsx`（或对应文件）：
  - 报告主体下方加 `<SolutionAttachSection>` 组件
  - case 状态 3 种显示分支：未归档（high>0）/ 已归档无方案 / 已归档有方案
  - 已归档无方案：dropzone（接受 docx，POST /api/runs/[id]/attach-solution）
  - 已归档有方案：`已挂方案：xxx.docx · [查看]`
  - 上传成功 toast + 刷新 case state
- [ ] `app/history/page.tsx` 或 `HistoryList.tsx`：
  - 每条 run 行尾加 case chip
  - 数据源：`/api/cases/mine` 或在现有 `loadRecentRuns` 里 join `case` 字段
- [ ] **commit 7**：`feat(p5-w1): business-side solution attach + history case chip`

**验收**：售前上传一份能过 lint 的 docx → 报告页看到归档状态 → 拖入方案 → 状态切换。

---

## Task 8 · Admin Sidebar 加导航 + 角标

**目标**：「知识库」分组进侧栏，badge 显示待复盘 draft 数。

- [ ] `components/admin/AdminSidebar.tsx`：
  - 在 "概览" 之后插入新组 "知识库"
  - 项 1："项目案例库" → `/admin/cases`，badge = draft count
  - 项 2："标准系统" → 占位，禁用 + 灰字 + tooltip "Phase C 上线"
- [ ] `app/api/admin/sidebar-counts/route.ts`：
  - 返回里加 `casesDraftCount: db.projectCase.count({ where: { outcome: "draft" } })`
- [ ] **commit 8**：`feat(p5-w1): admin sidebar adds knowledge-base group`

**验收**：侧栏能看到新分组；draft count 正确。

---

## Task 9 · 端到端冒烟 + 文档

- [ ] 冒烟脚本（手动）：
  1. 业务端上传一份 lint 过的 docx → 检查 case 自动建
  2. 报告页拖入方案 → solution 关联
  3. admin/cases 列表能看到 → 详情 → 改 outcome → chip 颜色更新
  4. admin 手动新建 case（不关联 run + 贴方案文本） → 列表出现
  5. 重跑同 docx → case 不重复建（验证 P-1 决策）
- [ ] 更新 `samples/README.md`（如有变化）
- [ ] 更新本 plan 文件 progress 注释
- [ ] **commit 9**：`docs(p5-w1): Phase A acceptance log + plan progress`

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
