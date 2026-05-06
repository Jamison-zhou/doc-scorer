# 项目案例库重设计 spec

**日期**：2026-05-06  
**模块**：`/admin/cases` · ProjectCase  
**状态**：待实现

---

## 背景与目标

项目案例库当前有三个核心目标，但三个都做得不够：

1. **处理积压**：PM 需要逐条给 draft 案例打 outcome 标签，现有逐页点入效率低
2. **搜索参考**：售前遇到新项目时查历史相似案例，但自动归档的案例数据极贫（无客户名、无上下文）
3. **知识提炼**：案例应与标准模块双向关联，但目前两个系统完全断开

本次重设计以「复盘」为核心流程，打通这三个目标。

---

## 核心设计决策

- 所有项目基于同一套标准版，**行业标签（`industry_tag`）无区分意义**，从 UI 下架
- 搜索维度：按**需求类型**（功能模块名称）查找历史案例
- 案例与标准模块建立显式关联，复盘打标同步维护模块使用统计
- 列表页采用**双模式**：浏览模式（默认）+ 复盘模式（按需切入）

---

## Section 1：数据模型变更

### 1.1 ProjectCase 新增字段

```prisma
model ProjectCase {
  // ...existing fields...
  standard_module_id  String?          // 复盘时关联的标准模块（outcome=standard 时填）
  standard_module     StandardModule?  @relation(fields: [standard_module_id], references: [id])
}
```

`StandardModule` 侧加反向关系：
```prisma
model StandardModule {
  // ...existing fields...
  cases  ProjectCase[]
}
```

### 1.2 industry_tag 处理

- **DB 字段保留**（兼容已有数据，不做迁移）
- **UI 全面下架**：列表过滤、卡片展示、详情编辑 modal 均去掉此字段
- API 层不再接受 `industry_tag` 写入（`caseUpdateSchema` 移除该字段）

### 1.3 新建 migration

文件名：`YYYYMMDDHHMMSS_add_standard_module_to_case`

```sql
ALTER TABLE "ProjectCase" ADD COLUMN "standard_module_id" TEXT;
ALTER TABLE "ProjectCase" ADD CONSTRAINT "ProjectCase_standard_module_id_fkey"
  FOREIGN KEY ("standard_module_id") REFERENCES "StandardModule"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
```

---

## Section 2：自动归档数据预填

### 2.1 修改 `detectionWorker.ts` 归档步骤

当前归档只写 `title`（裸需求名）和 `source/outcome`。改为：

```ts
// 从 detection_report 提取项目名
// 注意：extractor.ts 未识别时默认填 "未识别项目"，需过滤此哨兵值
const SENTINEL = "未识别项目";
const rawProjectName =
  typeof report.project_name === "string" ? report.project_name.trim() : "";
const projectName =
  rawProjectName && rawProjectName !== SENTINEL ? rawProjectName : null;

await db.projectCase.upsert({
  create: {
    requirement_run_id: job.runId,
    requirement_seq: seq,
    requirement_theme: theme.title,
    title: projectName ? `${projectName} · ${reqName}` : reqName,
    client_name: projectName ?? undefined,   // 新增
    source: "auto",
    outcome: "draft",
  },
  update: {
    requirement_theme: theme.title,
    title: projectName ? `${projectName} · ${reqName}` : reqName,
    // client_name 不覆盖（PM 可能已手动修改）
  },
});
```

**说明**：
- `update` 分支不覆盖 `client_name`，避免 PM 手动修改后被重新跑的 run 覆盖
- `title` 在 `update` 分支更新（项目名可能随修订版本变化）

---

## Section 3：复盘流程重设计

### 3.1 列表页：双模式

#### 浏览模式（默认）

与现有卡片网格基本一致，以下改动：

- 页头右侧加 **「开始复盘（N 条待处理）」** 按钮，N=0 时隐藏
- KPI strip 改为 SWR 驱动（退出复盘模式时 revalidate）
- 卡片展示更新：去掉 `industry_tag`，加标准模块徽章（若已关联）

#### 复盘模式（点击按钮进入）

全屏遮罩，单案例展示，不跳页。UI 布局：

```
┌─────────────────────────────────────────────────────┐
│  第 3 条 / 共 12 条待复盘        [×] 退出复盘模式   │
├─────────────────────────────────────────────────────┤
│  {project_name} · {req_name}                        │
│  客户：XX 项目 · 归档时间：2026-05-01               │
│  需求主题：二、需求 3: 商超收银机挂单               │
│  ─────────────────────────────────                  │
│  高 0  中 2  低 1  共 3                              │
├─────────────────────────────────────────────────────┤
│  复盘结论：[已用标准] [大量定制] [失败/被否]         │
│                                                     │
│  标准模块（outcome=standard 时显示）：              │
│  [搜索并选择模块...]                                │
│                                                     │
│  备注（可选）：___________________________________   │
│                                                     │
│  [← 上一条]  [跳过]  [保存并继续 →]  [查看详情↗]   │
└─────────────────────────────────────────────────────┘
```

键盘快捷键：
- `Enter`：保存并继续
- `Space` / `→`：跳过
- `←`：上一条
- `1` / `2` / `3`：快速选 standard / custom / failed

数据来源：`GET /api/admin/cases?outcome=draft&pageSize=50`，本地队列顺序处理，退出时刷新列表。若 draft 超过 50 条，本次复盘只处理前 50 条，退出后页头按钮会显示剩余数量，PM 可再次进入处理。

### 3.2 详情页：复盘区块更新

在现有 outcome 选择器 + 备注 textarea 之间插入：

```
用了哪个标准模块（可选，outcome=standard 时建议填）
[搜索模块名...]  ← 从 active StandardModule 列表中单选，可清除
```

已关联模块时，显示当前模块名 + 「修改」按钮。

---

## Section 4：列表页过滤与搜索优化

### 4.1 新增标准模块过滤

过滤栏加一个下拉：**按标准模块**。从 `GET /api/admin/standard-modules?isActive=true` 拉列表，单选，筛选"用了这个模块"的案例。

### 4.2 搜索范围扩大

搜索 `OR` 条件加入 `requirement_theme`：

```ts
where.OR = [
  { title: { contains: q.search, mode: "insensitive" } },
  { client_name: { contains: q.search, mode: "insensitive" } },
  { requirement_theme: { contains: q.search, mode: "insensitive" } },  // 新增
];
```

### 4.3 分页修复

列表页 SWR 请求中 `pageSize` 从硬编码 `100` 改为走正常分页参数，默认 `20`，支持翻页。

**注意**：此改动与 Section 7（实现顺序）第 6 步的列表页 UI 更新必须同步完成，单独改 pageSize 会导致当前 UI 只显示 20 条而没有翻页控件。

---

## Section 5：API 层变更

### 5.1 `lib/domain/cases/schemas.ts`

```ts
// caseUpdateSchema 变更（industry_tag 同时从 caseCreateSchema 移除）
export const caseUpdateSchema = z.object({
  title: titleField.optional(),
  client_name: z.string().trim().max(120).optional(),
  // industry_tag 从 update 和 create 两个 schema 均移除
  outcome: z.enum(CASE_OUTCOMES).optional(),
  outcome_note: z.string().trim().max(20_000).optional(),
  owner_id: z.string().min(1).nullable().optional(),
  archived_at: z.null().optional(),
  standard_module_id: z.string().min(1).nullable().optional(),  // 新增
}).refine(...)

// caseListQuerySchema 变更
export const caseListQuerySchema = z.object({
  // ...existing...
  standardModuleId: z.string().min(1).optional(),  // 新增
});
```

### 5.2 `PATCH /api/admin/cases/[id]`

保存时处理 `standard_module_id` 变更副作用（事务内）：

```
旧值 A → 新值 B：
  若 A 存在：StandardModule(A).usage_count -= 1
  若 B 存在：StandardModule(B).usage_count += 1, last_used_at = now()

旧值 null → 新值 B：
  StandardModule(B).usage_count += 1, last_used_at = now()

旧值 A → 新值 null：
  StandardModule(A).usage_count -= 1
```

先 `findUnique` 拿当前 `standard_module_id`，与新值对比后在同一事务里更新。

**重要**：`usage_count` 的增减必须使用 Prisma 原子操作，避免并发写入时的竞态条件：

```ts
// ✓ 正确：原子操作
await tx.standardModule.update({
  where: { id: newModuleId },
  data: { usage_count: { increment: 1 }, last_used_at: new Date() },
});

// ✗ 错误：先读后写（race condition）
const m = await tx.standardModule.findUnique({ where: { id: newModuleId } });
await tx.standardModule.update({ data: { usage_count: m.usage_count + 1 } });
```

### 5.3 `GET /api/admin/cases`

- 加 `standardModuleId` where 条件：`where.standard_module_id = q.standardModuleId`
- `select` 加：`standard_module: { select: { id: true, name: true } }`

### 5.4 `GET /api/admin/cases/[id]`

`include` 加：
```ts
standard_module: { select: { id: true, name: true, version: true } }
```

---

## 不在本次范围内

- 多对多：一个案例关联多个标准模块（Phase B）
- D0 LLM 自动推断标准模块（Phase B，需修改 D0 prompt 和输出 schema）
- `industry_tag` 字段从 DB 删除（迁移风险，留待后续清理）
- 案例导出（`/api/admin/cases/export`）的 `industry_tag` 列处理
- 复盘模式的键盘焦点管理细节（实现时处理）

---

## 实现顺序建议

1. DB migration + schema 更新（基础，其余依赖它）
2. `detectionWorker.ts` 归档预填（独立，无 UI 依赖）
3. API 层：`caseUpdateSchema` + `PATCH` 副作用逻辑
4. API 层：`GET /api/admin/cases` 过滤 + 搜索扩展
5. 详情页：复盘区块加标准模块选择器
6. 列表页：过滤调整 + KPI SWR 化
7. 复盘模式 UI（工作量最大，放最后）
