# 项目案例库重设计 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 重设计项目案例库——预填归档数据、打通案例与标准模块关联、加入快速复盘模式。

**Architecture:** 后端先行（schema → API），再做共享组件（ModulePicker），最后从小到大完成 UI（CaseDetail → ReviewMode → CaseList 集成）。所有 UI 复用现有设计系统（at-card / at-btn / at-input 等 CSS 类）。

**Tech Stack:** Next.js 15 App Router, Prisma ORM, PostgreSQL, Zod, SWR, Vitest

**Spec:** `docs/superpowers/specs/2026-05-06-case-library-redesign.md`

---

## 文件地图

| 文件 | 操作 | 职责 |
|------|------|------|
| `prisma/schema.prisma` | 修改 | 加 `standard_module_id` 字段和关系 |
| `lib/domain/cases/schemas.ts` | 修改 | 加 `standard_module_id`，删 `industry_tag`，加 `standardModuleId` 过滤 |
| `lib/domain/cases/schemas.test.ts` | 修改 | 补新字段测试 |
| `app/api/admin/cases/[id]/route.ts` | 修改 | PATCH 加 usage_count 副作用；GET 加 standard_module |
| `app/api/admin/cases/route.ts` | 修改 | GET 加 standardModuleId 过滤、requirement_theme 搜索、standard_module select |
| `app/admin/cases/[id]/page.tsx` | 修改 | SSR include 加 standard_module |
| `app/admin/cases/page.tsx` | 修改 | SSR select 加 standard_module |
| `lib/platform/detectionWorker.ts` | 修改 | 归档时从 detection_report 预填 client_name 和 title |
| `lib/platform/detectionWorker.test.ts` | 修改 | 补 client_name 预填测试 |
| `components/admin/ModulePicker.tsx` | 新建 | 可搜索的标准模块选择下拉，CaseDetail 和 ReviewMode 共用 |
| `components/admin/ReviewMode.tsx` | 新建 | 全屏复盘模式覆层，一次一条，键盘操作 |
| `components/admin/CaseDetail.tsx` | 修改 | 复盘区加 ModulePicker；删 industry_tag；加 requirement_theme 展示 |
| `components/admin/CaseCreateModal.tsx` | 修改 | 删 industry_tag 输入框 |
| `components/admin/CaseList.tsx` | 修改 | 加"开始复盘"按钮、标准模块过滤、分页、卡片更新、集成 ReviewMode |

---

## Task 1：DB Schema + Migration

**Files:**
- Modify: `prisma/schema.prisma`

- [ ] **Step 1: 修改 schema.prisma**

在 `ProjectCase` model 中，紧接 `archived_at` 之后加两行：

```prisma
  standard_module_id  String?
  standard_module     StandardModule? @relation(name: "CaseStandardModule", fields: [standard_module_id], references: [id], onDelete: SetNull)
```

在 `StandardModule` model 中，紧接 `archived_at` 之后加一行：

```prisma
  cases  ProjectCase[] @relation(name: "CaseStandardModule")
```

- [ ] **Step 2: 生成并运行 migration**

```bash
npx prisma migrate dev --name add_standard_module_to_case
```

预期输出：`The following migration(s) have been created and applied ...`

- [ ] **Step 3: 验证 Prisma Client 已更新**

```bash
npx prisma generate
```

预期输出：无错误，`Generated Prisma Client` 完成。

- [ ] **Step 4: Commit**

```bash
git add prisma/schema.prisma prisma/migrations/
git commit -m "feat(db): ProjectCase 加 standard_module_id 关联 StandardModule"
```

---

## Task 2：Domain Schemas 更新

**Files:**
- Modify: `lib/domain/cases/schemas.ts`
- Modify: `lib/domain/cases/schemas.test.ts`

- [ ] **Step 1: 更新 schemas.ts**

`caseCreateSchema` — 删除 `industry_tag` 字段（整块删掉那一行）：

```ts
// 删掉这行：
industry_tag: z.string().trim().min(1).max(60).optional(),
```

`caseUpdateSchema` — 删除 `industry_tag`，新增 `standard_module_id`：

```ts
export const caseUpdateSchema = z
  .object({
    title: titleField.optional(),
    client_name: z.string().trim().max(120).optional(),
    // industry_tag 已删除
    outcome: z.enum(CASE_OUTCOMES).optional(),
    outcome_note: z.string().trim().max(20_000).optional(),
    owner_id: z.string().min(1).nullable().optional(),
    archived_at: z.null().optional(),
    standard_module_id: z.string().min(1).nullable().optional(), // 新增
  })
  .refine((d) => Object.keys(d).length > 0, { message: "no fields to update" });
```

`caseListQuerySchema` — 新增 `standardModuleId`：

```ts
export const caseListQuerySchema = z.object({
  outcome: z.array(z.enum(CASE_OUTCOMES)).optional(),
  industry: z.string().trim().min(1).optional(),
  hasSolution: z.enum(["true", "false"]).optional(),
  search: z.string().trim().min(1).max(80).optional(),
  showArchived: z.enum(["true", "false"]).default("false"),
  standardModuleId: z.string().min(1).optional(), // 新增
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
```

更新导出类型：

```ts
export type CaseListQuery = z.infer<typeof caseListQuerySchema>;
```

- [ ] **Step 2: 在 schemas.test.ts 补测试**

在 `describe("caseUpdateSchema")` 块末尾加：

```ts
it("standard_module_id string → 通过", () => {
  const r = caseUpdateSchema.safeParse({ standard_module_id: "mod-abc" });
  expect(r.success).toBe(true);
});

it("standard_module_id null → 通过（清除关联）", () => {
  const r = caseUpdateSchema.safeParse({ standard_module_id: null });
  expect(r.success).toBe(true);
});

it("standard_module_id 空字符串 → 失败", () => {
  const r = caseUpdateSchema.safeParse({ standard_module_id: "" });
  expect(r.success).toBe(false);
});
```

在 `describe("caseListQuerySchema")` 块末尾加：

```ts
it("standardModuleId → 通过", () => {
  const r = caseListQuerySchema.safeParse({ standardModuleId: "mod-xyz" });
  expect(r.success).toBe(true);
  if (r.success) expect(r.data.standardModuleId).toBe("mod-xyz");
});
```

- [ ] **Step 3: 跑测试，确认全绿**

```bash
npx vitest run lib/domain/cases/schemas.test.ts
```

预期：所有测试 PASS。

- [ ] **Step 4: Commit**

```bash
git add lib/domain/cases/schemas.ts lib/domain/cases/schemas.test.ts
git commit -m "feat(schema): caseUpdateSchema 加 standard_module_id，删 industry_tag"
```

---

## Task 3：API cases/[id] — PATCH 副作用 + GET standard_module

**Files:**
- Modify: `app/api/admin/cases/[id]/route.ts`

- [ ] **Step 1: 更新 PATCH handler**

在 `PATCH` 函数中，原 `parsed.data` 直接 update 的逻辑改为带 usage_count 副作用的事务。

在 `requirePermission` 和解析 body 之后、`db.projectCase.update` 之前插入：

```ts
// 先拿当前 standard_module_id（用于判断是否变更）
const current = await db.projectCase.findUnique({
  where: { id },
  select: { standard_module_id: true },
});
if (!current) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

const oldModuleId = current.standard_module_id;
// parsed.data.standard_module_id 存在（包括 null）才算"有变更意图"
const newModuleId =
  "standard_module_id" in parsed.data ? parsed.data.standard_module_id : undefined;
const moduleChanged =
  newModuleId !== undefined && newModuleId !== oldModuleId;
```

把原来的 `db.projectCase.update(...)` 替换成事务：

```ts
try {
  const updated = await db.$transaction(async (tx) => {
    const c = await tx.projectCase.update({
      where: { id },
      data: {
        ...parsed.data,
        reviewer_id: a.session.user.id,
      },
      select: {
        id: true,
        title: true,
        client_name: true,
        outcome: true,
        outcome_note: true,
        updated_at: true,
        standard_module_id: true,
        reviewer: { select: { id: true, name: true, email: true } },
        standard_module: { select: { id: true, name: true } },
      },
    });

    if (moduleChanged) {
      if (oldModuleId) {
        await tx.standardModule.update({
          where: { id: oldModuleId },
          data: { usage_count: { decrement: 1 } },
        });
      }
      if (newModuleId) {
        await tx.standardModule.update({
          where: { id: newModuleId },
          data: { usage_count: { increment: 1 }, last_used_at: new Date() },
        });
      }
    }

    return c;
  });
  return NextResponse.json({ case: updated });
} catch {
  return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
}
```

- [ ] **Step 2: 更新 GET handler**

在 `GET` 函数的 `db.projectCase.findUnique` 的 `include` 里加：

```ts
standard_module: { select: { id: true, name: true, version: true } },
```

- [ ] **Step 3: 手动验证（无自动测试，改动已被 schemas 层覆盖）**

启动 dev server：`npm run dev`

在 `/admin/cases` 找一条案例，进详情页，确认页面正常加载（不报 500）。

- [ ] **Step 4: Commit**

```bash
git add app/api/admin/cases/[id]/route.ts
git commit -m "feat(api): cases/[id] PATCH 加 standard_module_id + usage_count 原子更新"
```

---

## Task 4：API cases 列表 — 过滤 + 搜索 + standard_module

**Files:**
- Modify: `app/api/admin/cases/route.ts`

- [ ] **Step 1: 更新 GET handler 的 where 构建**

在 `hasSolution` 过滤之后加：

```ts
if (q.standardModuleId) {
  where.standard_module_id = q.standardModuleId;
}
```

把搜索的 `where.OR` 改为：

```ts
if (q.search) {
  where.OR = [
    { title: { contains: q.search, mode: "insensitive" } },
    { client_name: { contains: q.search, mode: "insensitive" } },
    { requirement_theme: { contains: q.search, mode: "insensitive" } },
  ];
}
```

- [ ] **Step 2: 在 findMany 的 select 里加 standard_module**

```ts
select: {
  id: true,
  title: true,
  client_name: true,
  industry_tag: true,
  outcome: true,
  source: true,
  created_at: true,
  updated_at: true,
  last_accessed_at: true,
  archived_at: true,
  solution_id: true,
  requirement_run_id: true,
  reviewer: { select: { id: true, name: true, email: true } },
  owner: { select: { id: true, name: true, email: true } },
  standard_module: { select: { id: true, name: true } },  // 新增
},
```

- [ ] **Step 3: 验证 TypeScript 编译无错误**

```bash
npx tsc --noEmit
```

预期：无错误（或仅有与本次改动无关的预存错误）。

- [ ] **Step 4: 清理 dead code**

`caseListQuerySchema` 已删除 `industry` 字段，`q.industry` 永远为 `undefined`。同步删掉 route.ts 里的这段：

```ts
// 删掉：
if (q.industry) {
  where.industry_tag = { contains: q.industry, mode: "insensitive" };
}
```

- [ ] **Step 5: Commit**

```bash
git add app/api/admin/cases/route.ts
git commit -m "feat(api): cases 列表加 standardModuleId 过滤、requirement_theme 搜索、standard_module 字段"
```

---

## Task 5：detectionWorker 归档预填

**Files:**
- Modify: `lib/platform/detectionWorker.ts`
- Modify: `lib/platform/detectionWorker.test.ts`

- [ ] **Step 1: 在 detectionWorker.ts 加 projectName 提取逻辑**

在 Step 9（归档 ProjectCase 的代码块）的 `if (holisticReport)` 语句之前，紧接 `report` 变量可用之后加：

```ts
// 从 detection_report 提取项目名（哨兵值 "未识别项目" 视为无效）
const ARCHIVE_SENTINEL = "未识别项目";
const rawProjectName =
  typeof report.project_name === "string" ? report.project_name.trim() : "";
const archiveProjectName =
  rawProjectName && rawProjectName !== ARCHIVE_SENTINEL ? rawProjectName : null;
```

- [ ] **Step 2: 更新 upsert 的 create 分支**

找到归档 upsert 的 `create` 块，改为：

```ts
create: {
  requirement_run_id: job.runId,
  requirement_seq: seq,
  requirement_theme: theme.title,
  title: archiveProjectName ? `${archiveProjectName} · ${reqName}` : reqName,
  client_name: archiveProjectName ?? undefined,
  source: "auto",
  outcome: "draft",
},
update: {
  requirement_theme: theme.title,
  title: archiveProjectName ? `${archiveProjectName} · ${reqName}` : reqName,
  // client_name 不覆盖，PM 可能已手动修改
},
```

对 fallback（D0 未跑）的整文档 case，同样更新 `create` 中的 `title`：

```ts
create: {
  requirement_run_id: job.runId,
  requirement_seq: 0,
  title: archiveProjectName
    ? `${archiveProjectName} · ${file.filename.replace(/\.docx?$/i, "")}`
    : file.filename.replace(/\.docx?$/i, ""),
  client_name: archiveProjectName ?? undefined,
  source: "auto",
  outcome: "draft",
},
```

- [ ] **Step 3: 在 detectionWorker.test.ts 补测试**

找到现有"成功流程"测试（应该有一个描述检测完成的 it 块）。在该测试中，确认 mock 的 `db.projectCase.upsert` 被调用时 `create` 里含正确的 `client_name`。

在测试文件末尾加一个独立的 describe 块：

```ts
describe("projectCase 归档 client_name 预填", () => {
  it("detection_report.project_name 有效时写入 client_name", async () => {
    // 使用已有的 mock 体系
    // 让 runDetectionPipelineFull 返回含有效 project_name 的 report
    const { runDetectionPipelineFull } = await import("@/lib/domain/pipeline");
    const { db } = await import("./db");

    vi.mocked(runDetectionPipelineFull).mockResolvedValueOnce({
      report: {
        project_name: "某某项目",
        meta: { total_issues: 0, severity_counts: { high: 0, mid: 0, low: 0 }, llm_calls: 1 },
        requirement_groups: [],
      },
      holisticReport: {
        themes: [
          {
            title: "需求 1: 视频汇聚",
            items: [],
            severity_counts: { high: 0, mid: 0, low: 0 },
          },
        ],
        requirement_count: 1,
        completeness_gaps: [],
        adjustment: 0,
      },
    });

    // 触发 job（使用已有的 setup 逻辑，此处仅示意 assertion）
    // 断言 upsert create 含 client_name: "某某项目"
    // 注：具体 mock setup 参考已有"成功流程"测试
    const upsertCalls = vi.mocked(db.projectCase.upsert).mock.calls;
    const createArgs = upsertCalls[upsertCalls.length - 1]?.[0]?.create;
    expect(createArgs?.client_name).toBe("某某项目");
    expect(createArgs?.title).toBe("某某项目 · 视频汇聚");
  });

  it("project_name 为哨兵值 '未识别项目' 时 client_name 不填", async () => {
    // 同上，让 project_name = "未识别项目"
    // 断言 create.client_name 为 undefined
  });
});
```

> **注**：这两个 it 是示意结构。运行时需参考已有测试中 mock setup（storage、parseDocument、llmFactory、tokenBucket 等），复用相同的 setup 逻辑再加 assertion。

- [ ] **Step 4: 跑测试**

```bash
npx vitest run lib/platform/detectionWorker.test.ts
```

预期：已有测试全部 PASS，新测试 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/platform/detectionWorker.ts lib/platform/detectionWorker.test.ts
git commit -m "feat(worker): 归档 ProjectCase 时从 detection_report 预填 client_name 和 title"
```

---

## Task 6：ModulePicker 共享组件

**Files:**
- Create: `components/admin/ModulePicker.tsx`

- [ ] **Step 1: 创建 ModulePicker.tsx**

```tsx
"use client";

import * as React from "react";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";

interface Module {
  id: string;
  name: string;
  usage_count: number;
}

interface Props {
  value: string | null;
  onChange: (id: string | null) => void;
  disabled?: boolean;
}

export function ModulePicker({ value, onChange, disabled }: Props) {
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const { data } = useSWR<{ items: Module[] }>(
    "/api/admin/standard-modules?active=true",
    swrFetcher,
    { revalidateOnFocus: false },
  );

  const modules = data?.items ?? [];
  const filtered = search.trim()
    ? modules.filter((m) =>
        m.name.toLowerCase().includes(search.trim().toLowerCase()),
      )
    : modules;

  const selected = modules.find((m) => m.id === value) ?? null;

  // 点击外部关闭
  React.useEffect(() => {
    if (!open) return;
    function handle(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [open]);

  return (
    <div ref={containerRef} style={{ position: "relative" }}>
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <button
          type="button"
          className="at-input"
          disabled={disabled}
          onClick={() => setOpen((v) => !v)}
          style={{
            flex: 1,
            textAlign: "left",
            cursor: "pointer",
            color: selected ? "var(--ink)" : "var(--ink-4)",
            fontSize: 13,
          }}
        >
          {selected ? selected.name : "搜索并选择标准模块…"}
        </button>
        {value && (
          <button
            type="button"
            className="at-btn"
            disabled={disabled}
            onClick={() => { onChange(null); setSearch(""); }}
            style={{ padding: "6px 10px", fontSize: 12 }}
            title="清除"
          >
            ✕
          </button>
        )}
      </div>

      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            left: 0,
            right: 0,
            zIndex: 60,
            background: "var(--panel)",
            border: "1px solid var(--line)",
            borderRadius: "var(--r)",
            boxShadow: "var(--shadow-pop)",
            maxHeight: 240,
            overflowY: "auto",
          }}
        >
          <div style={{ padding: "6px 8px", borderBottom: "1px solid var(--line)" }}>
            <input
              className="at-input"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="输入模块名过滤…"
              style={{ width: "100%", fontSize: 12.5 }}
            />
          </div>
          {filtered.length === 0 ? (
            <div style={{ padding: "10px 14px", fontSize: 12, color: "var(--ink-3)" }}>
              无匹配模块
            </div>
          ) : (
            filtered.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => { onChange(m.id); setOpen(false); setSearch(""); }}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: "7px 14px",
                  fontSize: 13,
                  background: m.id === value ? "var(--panel-2)" : "none",
                  border: "none",
                  cursor: "pointer",
                  color: "var(--ink)",
                }}
              >
                {m.name}
                <span className="mono" style={{ marginLeft: 8, fontSize: 11, color: "var(--ink-3)" }}>
                  用了 {m.usage_count} 次
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: 验证 TypeScript 编译**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add components/admin/ModulePicker.tsx
git commit -m "feat(ui): 新增 ModulePicker 可搜索标准模块选择器"
```

---

## Task 7：CaseDetail 更新

**Files:**
- Modify: `components/admin/CaseDetail.tsx`
- Modify: `components/admin/CaseCreateModal.tsx`
- Modify: `app/admin/cases/[id]/page.tsx`

- [ ] **Step 1: 更新 CaseData 接口，加 standard_module**

在 `CaseDetail.tsx` 的 `CaseData` interface 中：
- 删除 `industry_tag: string | null;`（已下架）
- 新增：

```ts
standard_module: { id: string; name: string; version: string } | null;
```

- [ ] **Step 2: 更新组件 state**

在 `CaseDetail` 函数体内加 state：

```ts
const [moduleId, setModuleId] = React.useState<string | null>(
  data.standard_module?.id ?? null,
);
```

修改 `dirty` 判断加入 moduleId：

```ts
const dirty =
  outcome !== data.outcome ||
  (note ?? "") !== (data.outcome_note ?? "") ||
  moduleId !== (data.standard_module?.id ?? null);
```

修改 `saveReview` 函数，body 加 `standard_module_id`：

```ts
body: JSON.stringify({
  outcome,
  outcome_note: note || undefined,
  standard_module_id: moduleId,
}),
```

- [ ] **Step 3: 在复盘区块的 outcome 选择器和 textarea 之间插入 ModulePicker**

```tsx
import { ModulePicker } from "./ModulePicker";

// 在 outcome chip-row 之后，textarea 之前插入：
{outcome === "standard" && (
  <div className="field">
    <label>用了哪个标准模块</label>
    <ModulePicker
      value={moduleId}
      onChange={setModuleId}
      disabled={reviewBusy}
    />
  </div>
)}
```

- [ ] **Step 4: 从 Header 删除 industry_tag 展示**

找到 Header 的 `<div className="muted">` 里显示 `行业:{data.industry_tag...}` 的 `<span>`，删掉整行。

- [ ] **Step 5: 在需求面板加 requirement_theme 展示**

在 `RunSummary` 组件内，`run.project_name` 展示之后加：

若 case 有 `requirement_theme`，在需求面板顶部加一行。在 `CaseDetail` 中，`data` 里加 `requirement_theme: string | null`，并在左侧需求 `<section>` 内加：

```tsx
{data.requirement_theme && (
  <div className="mono" style={{ fontSize: 11, color: "var(--ink-3)", marginBottom: 10 }}>
    {data.requirement_theme}
  </div>
)}
```

- [ ] **Step 6: 删除 CaseEditModal 里的 industry 输入框**

在 `CaseEditModal` 中：
- 删除 `industry` state
- 删除 `industry_tag` 输入框的 `<div className="field">` 块
- 删除 `body: JSON.stringify({... industry_tag: industry.trim() ...})` 里的 `industry_tag` 字段

- [ ] **Step 7: 更新 app/admin/cases/[id]/page.tsx 的 SSR 查询**

在 `db.projectCase.findUnique` 的 `include` 里加：

```ts
standard_module: { select: { id: true, name: true, version: true } },
```

在传给 `CaseDetail` 的 `data` 对象里加：

```ts
standard_module: c.standard_module ?? null,
```

同时补 `requirement_theme`（该字段可能已存在，确认传递）：

在 `db.projectCase.findUnique` 里确认 `requirement_theme: true` 在 `include` 的 field select 里，若没有则手动在 `include.requirement_run` 外层加：不对，`requirement_theme` 是 ProjectCase 自己的字段，不用 include。在 CaseDetail 的 data prop 里加：

```ts
requirement_theme: c.requirement_theme ?? null,
```

- [ ] **Step 8: 更新 CaseCreateModal.tsx**

删掉 `industry` state、`industry` input 的整个 `<div className="field">` 块、body 里的 `industry_tag` 字段。

- [ ] **Step 9: 验证编译**

```bash
npx tsc --noEmit
```

- [ ] **Step 10: 手动验证**

启动 dev server，进 `/admin/cases` 找一条案例进详情，确认：
- 复盘区切到"已用标准"后 ModulePicker 出现
- 需求面板顶部显示 requirement_theme
- 编辑 modal 里没有"行业"输入框

- [ ] **Step 11: Commit**

```bash
git add components/admin/CaseDetail.tsx components/admin/CaseCreateModal.tsx app/admin/cases/[id]/page.tsx
git commit -m "feat(ui): CaseDetail 加标准模块选择器，删 industry_tag，展示 requirement_theme"
```

---

## Task 8：ReviewMode 组件

**Files:**
- Create: `components/admin/ReviewMode.tsx`

- [ ] **Step 1: 创建 ReviewMode.tsx**

```tsx
"use client";

import * as React from "react";
import { swrFetcher } from "@/lib/platform/swrFetcher";
import { ModulePicker } from "./ModulePicker";

type Outcome = "standard" | "custom" | "failed";

interface QueueItem {
  id: string;
  title: string;
  client_name: string | null;
  requirement_theme: string | null;
  requirement_run: {
    high_count: number | null;
    mid_count: number | null;
    low_count: number | null;
    total_issues: number | null;
  } | null;
}

interface Props {
  onClose: (didSave: boolean) => void;
}

const OUTCOME_LABEL: Record<Outcome, string> = {
  standard: "已用标准模块",
  custom: "大量定制",
  failed: "失败 / 被否",
};

export function ReviewMode({ onClose }: Props) {
  const [queue, setQueue] = React.useState<QueueItem[]>([]);
  const [index, setIndex] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [outcome, setOutcome] = React.useState<Outcome | null>(null);
  const [moduleId, setModuleId] = React.useState<string | null>(null);
  const [note, setNote] = React.useState("");
  const [busy, setSusy] = React.useState(false);
  const [savedCount, setSavedCount] = React.useState(0);

  // 加载队列
  React.useEffect(() => {
    swrFetcher("/api/admin/cases?outcome=draft&pageSize=50")
      .then((data: { items: QueueItem[] }) => {
        setQueue(data.items ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const current = queue[index] ?? null;
  const total = queue.length;

  // 重置当前条目的表单
  React.useEffect(() => {
    setOutcome(null);
    setModuleId(null);
    setNote("");
  }, [index]);

  // 键盘快捷键
  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // 如果焦点在 input/textarea 里，除 Enter 外不触发
      const tag = (e.target as HTMLElement).tagName;
      const inInput = tag === "INPUT" || tag === "TEXTAREA";

      if (e.key === "Enter" && !inInput) { e.preventDefault(); handleSave(); }
      if ((e.key === " " || e.key === "ArrowRight") && !inInput) { e.preventDefault(); handleSkip(); }
      if (e.key === "ArrowLeft" && !inInput) { e.preventDefault(); handlePrev(); }
      if (e.key === "1" && !inInput) setOutcome("standard");
      if (e.key === "2" && !inInput) setOutcome("custom");
      if (e.key === "3" && !inInput) setOutcome("failed");
      if (e.key === "Escape") onClose(savedCount > 0);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, outcome, moduleId, note, savedCount, busy]);

  async function handleSave() {
    if (!current || !outcome || busy) return;
    setSusy(true);
    try {
      await fetch(`/api/admin/cases/${current.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outcome,
          outcome_note: note.trim() || undefined,
          standard_module_id: moduleId,
        }),
      });
      setSavedCount((n) => n + 1);
      goNext();
    } finally {
      setSusy(false);
    }
  }

  function handleSkip() { goNext(); }
  function handlePrev() { if (index > 0) setIndex((i) => i - 1); }
  function goNext() {
    if (index >= total - 1) {
      onClose(savedCount > 0 || (outcome !== null));
    } else {
      setIndex((i) => i + 1);
    }
  }

  if (loading) {
    return (
      <Overlay>
        <div style={{ color: "var(--ink-3)", fontSize: 14 }}>加载中…</div>
      </Overlay>
    );
  }

  if (total === 0) {
    return (
      <Overlay>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 18, marginBottom: 12 }}>没有待复盘的案例</div>
          <button type="button" className="at-btn" onClick={() => onClose(false)}>关闭</button>
        </div>
      </Overlay>
    );
  }

  if (!current) {
    return (
      <Overlay>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 18, marginBottom: 8 }}>✓ 本批复盘完成</div>
          <div style={{ fontSize: 13, color: "var(--ink-3)", marginBottom: 16 }}>
            已复盘 {savedCount} 条
          </div>
          <button type="button" className="at-btn at-btn-solid" onClick={() => onClose(savedCount > 0)}>
            返回列表
          </button>
        </div>
      </Overlay>
    );
  }

  const run = current.requirement_run;

  return (
    <Overlay>
      <div
        style={{
          background: "var(--panel)",
          border: "1px solid var(--line)",
          borderRadius: "var(--r)",
          boxShadow: "var(--shadow-pop)",
          width: "min(640px, 90vw)",
          maxHeight: "85vh",
          overflowY: "auto",
          padding: 0,
        }}
      >
        {/* 头部进度 */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "14px 20px",
            borderBottom: "1px solid var(--line)",
            fontSize: 13,
          }}
        >
          <span className="mono" style={{ color: "var(--ink-3)" }}>
            第 {index + 1} 条 / 共 {total} 条待复盘
          </span>
          <button
            type="button"
            className="at-btn"
            onClick={() => onClose(savedCount > 0)}
            style={{ padding: "4px 10px", fontSize: 12 }}
          >
            ✕ 退出
          </button>
        </div>

        {/* 案例信息 */}
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--line)" }}>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 400, marginBottom: 6 }}>
            {current.title}
          </div>
          {current.requirement_theme && (
            <div className="mono" style={{ fontSize: 11, color: "var(--ink-3)", marginBottom: 8 }}>
              {current.requirement_theme}
            </div>
          )}
          {run && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {[
                { label: "高", n: run.high_count ?? 0, color: "var(--high)" },
                { label: "中", n: run.mid_count ?? 0, color: "var(--warn)" },
                { label: "低", n: run.low_count ?? 0, color: "var(--ink-3)" },
                { label: "共", n: run.total_issues ?? 0, color: "var(--ink-2)" },
              ].map(({ label, n, color }) => (
                <span
                  key={label}
                  style={{
                    display: "inline-flex",
                    gap: 4,
                    alignItems: "baseline",
                    padding: "3px 10px",
                    fontSize: 11,
                    borderRadius: "var(--r)",
                    background: "var(--panel-2)",
                  }}
                >
                  {label}
                  <b className="mono tnum" style={{ color, fontSize: 12 }}>{n}</b>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 复盘表单 */}
        <div style={{ padding: "16px 20px" }}>
          {/* Outcome */}
          <div className="field" style={{ marginBottom: 14 }}>
            <label style={{ fontSize: 12 }}>
              复盘结论 <span className="mono" style={{ opacity: .4, fontSize: 10 }}>1/2/3</span>
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              {(["standard", "custom", "failed"] as Outcome[]).map((o, i) => (
                <button
                  key={o}
                  type="button"
                  className={`at-btn ${outcome === o ? "at-btn-active" : ""}`}
                  onClick={() => setOutcome(o)}
                  disabled={busy}
                  style={{ flex: 1, padding: "8px 0", fontSize: 12.5 }}
                >
                  {i + 1}. {OUTCOME_LABEL[o]}
                </button>
              ))}
            </div>
          </div>

          {/* 标准模块 */}
          {outcome === "standard" && (
            <div className="field" style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 12 }}>用了哪个标准模块</label>
              <ModulePicker value={moduleId} onChange={setModuleId} disabled={busy} />
            </div>
          )}

          {/* 备注 */}
          <div className="field" style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 12 }}>备注（可选）</label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              disabled={busy}
              placeholder="复盘备注…"
              style={{
                width: "100%",
                padding: 8,
                border: "1px solid var(--line)",
                borderRadius: "var(--r)",
                background: "var(--panel)",
                fontSize: 12.5,
                fontFamily: "var(--font-sans)",
                color: "var(--ink)",
                outline: "none",
                resize: "vertical",
                boxSizing: "border-box",
              }}
            />
          </div>

          {/* 操作行 */}
          <div style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center" }}>
            <button
              type="button"
              className="at-btn"
              onClick={handlePrev}
              disabled={index === 0 || busy}
              style={{ padding: "8px 14px", fontSize: 12 }}
            >
              ← 上一条
            </button>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="at-btn"
                onClick={handleSkip}
                disabled={busy}
                style={{ padding: "8px 14px", fontSize: 12 }}
              >
                跳过 →
              </button>
              <a
                href={`/admin/cases/${current.id}`}
                target="_blank"
                rel="noreferrer"
                className="at-btn"
                style={{ padding: "8px 14px", fontSize: 12 }}
              >
                查看详情 ↗
              </a>
              <button
                type="button"
                className="at-btn at-btn-solid"
                onClick={handleSave}
                disabled={!outcome || busy}
                style={{ padding: "8px 20px", fontSize: 12 }}
              >
                {busy ? "保存中…" : "保存并继续 Enter"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Overlay>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "oklch(0.20 0.02 260 / 0.48)",
        display: "grid",
        placeItems: "center",
        zIndex: 200,
        padding: "40px 20px",
      }}
    >
      {children}
    </div>
  );
}
```

- [ ] **Step 2: 验证 TypeScript 编译**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add components/admin/ReviewMode.tsx
git commit -m "feat(ui): 新增 ReviewMode 全屏复盘模式组件"
```

---

## Task 9：CaseList 集成（浏览模式更新 + ReviewMode 接入）

**Files:**
- Modify: `components/admin/CaseList.tsx`
- Modify: `app/admin/cases/page.tsx`

- [ ] **Step 1: 更新 CaseRow 类型，加 standard_module**

```ts
export interface CaseRow {
  // ...existing...
  standard_module: { id: string; name: string } | null; // 新增
}
```

删掉 `industry_tag: string | null;`（或保留字段但不显示，取决于是否还需要兼容旧数据）。保持字段但不显示更安全：不删类型，只删 UI 渲染。

- [ ] **Step 2: 更新 ListResp 类型**

在 `interface ListResp` 的 items 里加：

```ts
standard_module: { id: string; name: string } | null;
```

- [ ] **Step 3: 加 reviewModeOpen state 和 standardModuleId 过滤 state**

```ts
const [reviewModeOpen, setReviewModeOpen] = React.useState(false);
const [standardModuleId, setStandardModuleId] = React.useState<string | null>(null);
```

- [ ] **Step 4: 更新 SWR query string**

把 `qs` 拼接加入 `standardModuleId`：

```ts
if (standardModuleId) qs.set("standardModuleId", standardModuleId);
```

更新 `isInitial` 判断：

```ts
const isInitial =
  outcomeFilter === "all" &&
  !searchDebounced &&
  hasSolution === "all" &&
  !showArchived &&
  !standardModuleId; // 新增
```

- [ ] **Step 5: 加分页 state 和翻页逻辑**

```ts
const [page, setPage] = React.useState(1);
```

SWR query 加 `qs.set("page", String(page))`（原来硬编码 pageSize=100，改为 pageSize=20）：

```ts
qs.set("pageSize", "20");
qs.set("page", String(page));
```

过滤变化时重置 page：在 `React.useEffect`（监听 outcomeFilter 等）中加 `setPage(1)`。

翻页控件在列表底部：

```tsx
{!isInitial && data && data.total > 20 && (
  <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 16 }}>
    <button
      type="button"
      className="at-btn"
      disabled={page === 1}
      onClick={() => setPage((p) => p - 1)}
      style={{ padding: "6px 14px", fontSize: 12 }}
    >
      ← 上一页
    </button>
    <span className="mono" style={{ fontSize: 12, color: "var(--ink-3)", alignSelf: "center" }}>
      第 {page} 页 / 共 {Math.ceil(data.total / 20)} 页
    </span>
    <button
      type="button"
      className="at-btn"
      disabled={page * 20 >= data.total}
      onClick={() => setPage((p) => p + 1)}
      style={{ padding: "6px 14px", fontSize: 12 }}
    >
      下一页 →
    </button>
  </div>
)}
```

- [ ] **Step 6: 在页头加"开始复盘"按钮**

在"+ 手动新建案例"按钮左侧加：

```tsx
{draftCount > 0 && (
  <button
    type="button"
    className="at-btn"
    onClick={() => setReviewModeOpen(true)}
    style={{ padding: "8px 16px", fontSize: 13 }}
  >
    开始复盘（{draftCount} 条待处理）
  </button>
)}
```

`draftCount` 从 `counts.draft` 读取（已经是 SSR 数据）。

- [ ] **Step 7: 卡片更新**

在卡片的 `「{r.client_name ?? "—"}...」` 行删掉 `r.industry_tag` 部分：

```tsx
「{r.client_name ?? "—"}」
```

若 `r.standard_module`，在卡片 footer 右侧加模块徽章：

```tsx
{r.standard_module && (
  <span
    className="mono"
    style={{
      fontSize: 10,
      color: "var(--sage)",
      border: "1px solid var(--sage)",
      borderRadius: 3,
      padding: "1px 5px",
    }}
  >
    {r.standard_module.name}
  </span>
)}
```

- [ ] **Step 8: 集成 ReviewMode 组件**

在文件顶部 import：

```ts
import { ReviewMode } from "./ReviewMode";
```

在 `return` 底部的 `{createOpen && ...}` 后加：

```tsx
{reviewModeOpen && (
  <ReviewMode
    onClose={(didSave) => {
      setReviewModeOpen(false);
      if (didSave) {
        // 刷新 SWR 列表数据 + SSR counts
        router.refresh();
      }
    }}
  />
)}
```

- [ ] **Step 9: 更新 app/admin/cases/page.tsx 的 select**

在 `db.projectCase.findMany` 的 `select` 里加：

```ts
standard_module: { select: { id: true, name: true } },
```

在 `initial` 数组 map 里加：

```ts
standard_module: r.standard_module ?? null,
```

- [ ] **Step 10: 验证编译**

```bash
npx tsc --noEmit
```

- [ ] **Step 11: 端到端手动验证**

启动 `npm run dev`，依次验证：

1. `/admin/cases` 加载正常，KPI strip 显示，卡片不显示 `industry_tag`
2. 若有 draft 案例，页头出现"开始复盘"按钮
3. 点击进入复盘模式：能展示案例信息，outcome 选择正常，Enter 保存跳下一条，退出后列表刷新
4. 搜索框输入需求关键字（如"视频汇聚"），结果包含 requirement_theme 匹配
5. 案例详情页复盘区"已用标准"后出现 ModulePicker，保存后 StandardModule.usage_count 更新

- [ ] **Step 12: Commit**

```bash
git add components/admin/CaseList.tsx app/admin/cases/page.tsx
git commit -m "feat(ui): CaseList 接入 ReviewMode、标准模块过滤、分页、卡片更新"
```

---

## 完成后验收清单

- [ ] `standard_module_id` migration 正常运行，Prisma Client 无错误
- [ ] 归档 case 的 `client_name` 自动填入项目名（哨兵值过滤正常）
- [ ] PATCH 案例时 `StandardModule.usage_count` 原子递增/递减
- [ ] 案例列表搜索可以命中 `requirement_theme`
- [ ] `industry_tag` 在所有 UI 入口消失
- [ ] 复盘模式可流畅完成一批案例打标
- [ ] `npx tsc --noEmit` 无错误
- [ ] `npx vitest run` 已有测试全绿
